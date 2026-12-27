import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  installMocks,
  mockLayer,
  mockWarnings,
  type WriteGate,
} from "../../../../src/capture/mocks/install.js";
import type { Mocks } from "../../../../src/capture/mocks/types.js";
import { installWriteGuard } from "../../../../src/capture/scenarios/guard.js";

type Op = { operationName?: string; query: string };

// Vrai front et vraie API sur deux ports : `route.fetch` et le CORS ne se testent pas simulés.
let front: Server;
let api: Server;
let frontUrl = "";
let apiUrl = "";
let browser: Browser | null = null;
let page: Page;
/** Ce que l'API a vraiment reçu. */
let received: string[] = [];
let cookies: string[] = [];

const listen = async (handler: (req: IncomingMessage, res: ServerResponse) => void) => {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://localhost:${(server.address() as AddressInfo).port}` };
};

const replyTo = (op: Op) => ({ data: { from: `real ${op.operationName ?? "?"}`, items: ["db"] } });

beforeAll(async () => {
  ({ server: front, url: frontUrl } = await listen((_req, res) => {
    res.setHeader("content-type", "text/html");
    res.end("<h1>Front</h1>");
  }));
  ({ server: api, url: apiUrl } = await listen((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      res.setHeader("access-control-allow-origin", frontUrl);
      res.setHeader("access-control-allow-credentials", "true");
      res.setHeader("access-control-allow-headers", "content-type, authorization");
      if (req.method === "OPTIONS") return res.end();
      cookies.push(req.headers.cookie ?? "");
      if (req.url === "/away") {
        received.push("GET /away");
        return res.writeHead(302, { location: "http://example.com/" }).end();
      }
      res.setHeader("content-type", "application/json");
      if (req.url !== "/graphql") {
        received.push(`${req.method} ${req.url}`);
        return res.end(JSON.stringify({ from: "real rest" }));
      }
      const parsed = JSON.parse(body) as Op | Op[];
      for (const op of [parsed].flat()) received.push(op.operationName ?? "?");
      res.end(JSON.stringify(Array.isArray(parsed) ? parsed.map(replyTo) : replyTo(parsed)));
    });
  }));
  browser = await chromium.launch().catch(() => null);
});

afterAll(async () => {
  await browser?.close();
  front.close();
  api.close();
});

beforeEach(async (ctx) => {
  if (!browser) return ctx.skip();
  received = [];
  cookies = [];
  const context = await browser.newContext();
  await context.addCookies([{ name: "session", value: "fake", url: frontUrl }]);
  page = await context.newPage();
  await page.goto(frontUrl);
  return () => context.close();
});

/** Appel de la page vers l'API d'une autre origine, avec cookies et en-tête (donc preflight). */
const call = (path: string, body?: unknown, method = body ? "POST" : "GET") =>
  page.evaluate(
    ([url, method, body]) =>
      fetch(url!, {
        method,
        credentials: "include",
        headers: { "content-type": "application/json", authorization: "Bearer fake" },
        ...(body ? { body } : {}),
      })
        .then((res) => res.json())
        .catch((error: Error) => `failed: ${error.message}`),
    [`${apiUrl}${path}`, method, body ? JSON.stringify(body) : ""] as const,
  );

const query = (operationName: string): Op => ({
  operationName,
  query: `query ${operationName} { a }`,
});
const mutation = (operationName: string): Op => ({
  operationName,
  query: `mutation ${operationName} { a }`,
});

const install = async (mocks: Mocks, gate?: WriteGate) => {
  const layer = mockLayer(mocks);
  if (gate) await installWriteGuard(page, gate.blocked, gate.allowWrites);
  const remove = await installMocks(page, [layer], { data: { email: "me@app.test" } }, gate);
  return { layer, remove };
};

describe("installMocks (real browser, API on another origin)", () => {
  it("answers with fixed data, without the real request, then stops when removed", async () => {
    const { layer, remove } = await install({
      GetInvite: { data: { invite: "fake" } },
      "GET /api/sites": [{ id: 1 }],
      GetTypo: { data: {} },
    });
    expect(await call("/graphql", query("GetInvite"))).toEqual({ data: { invite: "fake" } });
    // Sans `operationName` : le nom est lu dans la requête.
    expect(await call("/graphql", { query: "query GetInvite { a }" })).toEqual({
      data: { invite: "fake" },
    });
    expect(await call("/api/sites?page=2")).toEqual([{ id: 1 }]);
    expect(received).toEqual([]);
    expect(await call("/graphql", query("Other"))).toMatchObject({ data: { from: "real Other" } });
    expect(mockWarnings(layer)).toEqual(["mock never called: GetTypo"]);
    await remove();
    expect(await call("/api/sites")).toEqual({ from: "real rest" });
  });

  it("gives the real response, with its cookies, and the local data to a function", async () => {
    const { layer } = await install({
      GetInvite: (real, { data }) => {
        real.data.items.push(data.email);
        return real;
      },
      "GET /api/me": async (real) => ({ ...real, name: "Mocked" }),
    });
    expect(await call("/graphql", query("GetInvite"))).toEqual({
      data: { from: "real GetInvite", items: ["db", "me@app.test"] },
    });
    expect(await call("/api/me")).toEqual({ from: "real rest", name: "Mocked" });
    expect(cookies).toEqual(["session=fake", "session=fake"]);
    expect(mockWarnings(layer)).toEqual([]);
  });

  it("sends only the other operations of a batch and keeps the order", async () => {
    await install({
      Fixed: { data: { from: "fixed" } },
      Edited: (real) => ({ data: { from: `edited ${real.data.from}` } }),
    });
    expect(await call("/graphql", [query("A"), query("Fixed"), query("Edited")])).toEqual([
      { data: { from: "real A", items: ["db"] } },
      { data: { from: "fixed" } },
      { data: { from: "edited real Edited" } },
    ]);
    expect(received).toEqual(["A", "Edited"]);
    expect(await call("/graphql", [query("Fixed")])).toEqual([{ data: { from: "fixed" } }]);
    expect(received).toHaveLength(2);
  });

  it("answers a write with fixed data and never sends it, guard on or off", async () => {
    const gate: WriteGate = { blocked: [], allowWrites: [] };
    await install(
      { AcceptInvite: { data: { ok: true } }, "POST /api/sites": { id: 9 }, Fixed: { data: {} } },
      gate,
    );
    expect(await call("/graphql", mutation("AcceptInvite"))).toEqual({ data: { ok: true } });
    expect(await call("/api/sites", { name: "x" })).toEqual({ id: 9 });
    expect(gate.blocked).toEqual([]);
    // La garde bloque toujours les autres écritures, aussi dans un lot en partie simulé.
    expect(await call("/graphql", mutation("DeleteSite"))).toContain("failed");
    expect(await call("/graphql", [query("Fixed"), mutation("DeleteAll")])).toContain("failed");
    expect(gate.blocked).toEqual(["mutation DeleteSite", "mutation DeleteAll"]);
    expect(received).toEqual([]);
  });

  it("refuses a function for a mutation, even allowed or after a fragment", async () => {
    const gate: WriteGate = { blocked: [], allowWrites: ["AcceptInvite"] };
    const { layer } = await install({ AcceptInvite: (real) => real }, gate);
    expect(await call("/graphql", mutation("AcceptInvite"))).toContain("failed");
    const query = "fragment F on Site { id } mutation AcceptInvite { a { ...F } }";
    expect(await call("/graphql", { operationName: "AcceptInvite", query })).toContain("failed");
    expect(received).toEqual([]);
    expect(gate.blocked).toEqual(["mutation AcceptInvite", "mutation AcceptInvite"]);
    expect([...layer.answered]).toEqual([]);
    expect(mockWarnings(layer)).toEqual([
      'mock "AcceptInvite": a function sends the real request, a write needs fixed data',
    ]);
  });

  it("cuts the request and explains when a mock cannot answer", async () => {
    const { layer } = await install({
      Forgot: () => undefined,
      Throws: (real) => real.data.missing.id,
      "GET /away": (real) => real,
    });
    for (const name of ["Forgot", "Throws"])
      expect(await call("/graphql", query(name))).toContain("failed");
    // Redirection vers un hôte distant : jamais suivie.
    expect(await call("/away")).toContain("failed");
    expect(mockWarnings(layer)).toEqual([
      'mock "Forgot": no response body',
      expect.stringContaining('mock "Throws": Cannot read properties of undefined'),
      'mock "GET /away": the real response is not JSON (HTTP 302)',
    ]);
  });

  it("never sends the real request to a remote host", async () => {
    const layer = mockLayer({ "GET /v1/me": (real) => real, "GET /v1/plan": { plan: "pro" } });
    await installMocks(page, [layer], { data: {} });
    const get = (path: string) =>
      page.evaluate(
        (url) =>
          fetch(url)
            .then((res) => res.json())
            .catch(() => "failed"),
        `https://api.remote.test${path}`,
      );
    expect(await get("/v1/me")).toBe("failed");
    expect(await get("/v1/plan")).toEqual({ plan: "pro" });
    expect(mockWarnings(layer)[0]).toContain("real request must be local");
  });

  it("lets the first layer win", async () => {
    const scenario = mockLayer({ GetInvite: { data: { from: "scenario" } } });
    const route = mockLayer({ GetInvite: { data: { from: "route" } }, Me: { data: { me: 1 } } });
    await installMocks(page, [scenario, route], { data: {} });
    expect(await call("/graphql", query("GetInvite"))).toEqual({ data: { from: "scenario" } });
    expect(await call("/graphql", query("Me"))).toEqual({ data: { me: 1 } });
    expect([...route.answered]).toEqual(["Me"]);
  });
});
