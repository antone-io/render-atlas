import { readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  commandLine,
  createLauncher,
  runRequestToFlags,
  type Launcher,
} from "../../../../src/server/launcher.js";
import { beginStep } from "../../../../src/report/undo.js";
import type { ReportHistory } from "../../../../src/report/history-types.js";
import type { LauncherInfo, RunStatus } from "../../../../src/server/launcher-types.js";
import { startViewServer } from "../../../../src/server/view-server.js";
import { makeConfig, makeTempDir, writeFile } from "../../helpers.js";

describe("runRequestToFlags", () => {
  it("turns every option into its CLI flag", () => {
    expect(
      runRequestToFlags({
        only: "/settings",
        locales: ["fr", "en"],
        viewports: ["desktop"],
        workers: 2,
        scale: 1,
        states: true,
        statesMax: 10,
        statesTime: 30,
        scenarios: true,
      }),
    ).toEqual([
      "--only",
      "/settings",
      "--locale",
      "fr,en",
      "--viewport",
      "desktop",
      "--workers",
      "2",
      "--scale",
      "1",
      "--states",
      "--states-max",
      "10",
      "--states-time",
      "30",
      "--scenarios",
    ]);
  });

  it("gives no flag for empty or false options, and ignores unknown fields", () => {
    expect(
      runRequestToFlags({
        only: "",
        locales: [],
        states: false,
        statesMax: 5,
        scenarios: false,
        extra: 1,
      }),
    ).toEqual([]);
    expect(runRequestToFlags({})).toEqual([]);
  });

  it("refuses wrong types", () => {
    expect(() => runRequestToFlags(null)).toThrow("JSON object");
    expect(() => runRequestToFlags([])).toThrow("JSON object");
    expect(() => runRequestToFlags({ locales: "fr" })).toThrow("locales");
    expect(() => runRequestToFlags({ locales: [""] })).toThrow("locales");
    expect(() => runRequestToFlags({ workers: 1.5 })).toThrow("workers");
    expect(() => runRequestToFlags({ workers: "2" })).toThrow("workers");
    expect(() => runRequestToFlags({ states: "yes" })).toThrow("states");
    expect(() => runRequestToFlags({ only: 3 })).toThrow("only");
    expect(() => runRequestToFlags({ personas: "admin" })).toThrow("personas");
  });

  it("turns personas into --persona", () => {
    expect(runRequestToFlags({ personas: ["admin", "agence"] })).toEqual([
      "--persona",
      "admin,agence",
    ]);
    expect(runRequestToFlags({ personas: [] })).toEqual([]);
  });
});

describe("runRequestToFlags: name", () => {
  it("turns name into --name, and ignores an empty one", () => {
    expect(runRequestToFlags({ name: "Refonte mobile" })).toEqual(["--name", "Refonte mobile"]);
    expect(runRequestToFlags({ name: "" })).toEqual([]);
    expect(() => runRequestToFlags({ name: 3 })).toThrow("name");
  });
});

describe("commandLine", () => {
  it("quotes the values that the shell would read", () => {
    expect(commandLine(["--states", "--locale", "all"])).toBe(
      "render-atlas capture --states --locale all",
    );
    expect(commandLine(["--only", "/$,/pricing$"])).toBe(
      "render-atlas capture --only '/$,/pricing$'",
    );
    expect(commandLine(["--only", "it's"])).toBe("render-atlas capture --only 'it'\\''s'");
  });
});

// Faux cli.js : écrit un rapport et sa ligne `report:`, ou attend SIGINT avec `--only slow`.
const FAKE_CLI = `
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
console.log("[render-atlas] args " + JSON.stringify(args));
if (args[0] === "refresh") {
  if (args.includes("en/desktop/kept")) {
    console.log("[1/1] ✗ en desktop kept (1.0 s)");
    console.error("[render-atlas] ✗ en/desktop/kept kept its previous image: HTTP 500");
    process.exit(1);
  }
  console.log("[render-atlas] 1 captures, 4 workers → " + path.relative(process.cwd(), path.join(path.resolve(args[1]), "_refresh/one")));
  console.log("[1/1] ✓ en desktop a (1.0 s)");
  console.log("[render-atlas] ✓ updated: en/desktop/a");
  process.exit(0);
}
if (args.includes("slow")) {
  process.on("SIGINT", () => { console.log("[render-atlas] session revoked"); process.exit(130); });
  console.log("[render-atlas] waiting");
  setInterval(() => {}, 1000);
} else if (args.includes("live")) {
  // Capture en cours : données live écrites, pas encore de summary.json.
  const dir = path.join(process.cwd(), "reports", "2026-12-08_11-00-00");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "atlas-data.js"), "window.__ATLAS_DATA__ = " + JSON.stringify({ "summary.json": { run: "live", results: [] }, __live: true }) + ";");
  // Arrêt propre : le rapport partiel est écrit.
  process.on("SIGINT", () => {
    writeFileSync(path.join(dir, "summary.json"), JSON.stringify({ run: "stopped", interrupted: true, results: [{ file: "a.png" }] }));
    process.exit(130);
  });
  console.log("[render-atlas] 1 captures, 4 workers → reports/2026-12-08_11-00-00");
  setInterval(() => {}, 1000);
} else if (args.includes("live-persona")) {
  const dir = path.join(process.cwd(), "reports", "2026-12-08_12-00-00");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "atlas-data.js"), "window.__ATLAS_DATA__ = " + JSON.stringify({ "summary.json": { run: "persona", results: [{ file: "a.png" }] }, __live: true }) + ";");
  process.on("SIGINT", () => process.exit(130));
  console.log("[render-atlas] 1 captures (admin), 4 workers → reports/2026-12-08_12-00-00");
  setInterval(() => {}, 1000);
} else if (args.includes("fail")) {
  console.error("[render-atlas] ✗ boom");
  process.exit(1);
} else {
  const dir = path.join(process.cwd(), "reports", "2026-12-08_10-00-00");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "summary.json"), JSON.stringify({ run: "new", results: [] }));
  console.error("a line on stderr");
  console.log("[render-atlas] report: " + dir);
}
`;

describe("launcher server", () => {
  const tmp = makeTempDir();
  let launcher: Launcher;
  let server: http.Server;
  let port = 0;
  // Lignes envoyées au terminal de `ui` (option onLine).
  const terminal: string[] = [];

  beforeAll(async () => {
    writeFile(
      tmp.dir,
      "reports/2026-12-01_10-00-00/summary.json",
      JSON.stringify({ run: "old", results: [] }),
    );
    writeFile(tmp.dir, "viewer/index.html", "<h1>pages</h1>");
    writeFile(tmp.dir, "viewer/run/index.html", "<h1>launcher</h1>");
    writeFile(tmp.dir, "viewer/_next/app.js", "app");
    writeFile(tmp.dir, "viewer/atlas-data.js", "stale");
    const cliPath = writeFile(tmp.dir, "fake-cli.mjs", FAKE_CLI);
    const config = makeConfig({
      locales: ["fr", "en"],
      outDir: path.join(tmp.dir, "reports"),
      defaults: { viewports: "all", scale: 1, statesTime: 60 },
    });
    launcher = createLauncher({
      config,
      cwd: tmp.dir,
      cliPath,
      onLine: (line) => terminal.push(line),
    });
    server = await startViewServer({
      reportDir: launcher.reportDir,
      outDir: path.join(tmp.dir, "reports"),
      viewerDir: path.join(tmp.dir, "viewer"),
      port: 0,
      handle: launcher.handle,
      launcher: true,
      live: launcher.live,
      liveDir: launcher.liveDir,
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    port = address.port;
  });

  afterAll(async () => {
    await launcher.stop();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    tmp.cleanup();
  });

  type Res = {
    status: number;
    body: string;
    headers: http.IncomingHttpHeaders;
    json: () => unknown;
  };
  function request(
    urlPath: string,
    init: { method?: string; headers?: Record<string, string>; body?: string } = {},
  ) {
    return new Promise<Res>((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          path: urlPath,
          method: init.method ?? "GET",
          headers: { host: `127.0.0.1:${port}`, ...init.headers },
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk: string) => (body += chunk));
          res.on("end", () =>
            resolve({
              status: res.statusCode ?? 0,
              body,
              headers: res.headers,
              json: () => JSON.parse(body),
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(init.body);
    });
  }
  const post = (urlPath: string, body: unknown, headers: Record<string, string> = {}) =>
    request(urlPath, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });

  async function waitFor(check: (run: RunStatus) => boolean): Promise<RunStatus> {
    for (let i = 0; i < 100; i++) {
      const run = (await request("/api/run")).json() as RunStatus;
      if (check(run)) return run;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("timeout");
  }

  it("refuses a Host that is not local (DNS rebinding)", async () => {
    expect(
      (await request("/api/launcher", { headers: { host: `evil.example:${port}` } })).status,
    ).toBe(403);
    expect((await request("/api/launcher", { headers: { host: "127.0.0.1:1" } })).status).toBe(403);
    expect(
      (await request("/api/launcher", { headers: { host: `localhost:${port}` } })).status,
    ).toBe(200);
  });

  it("refuses a POST from another site or without JSON", async () => {
    expect((await post("/api/run", {}, { origin: "http://evil.example" })).status).toBe(403);
    expect((await post("/api/run", {}, { "content-type": "text/plain" })).status).toBe(415);
    expect((await request("/api/run", { method: "POST", body: "{}" })).status).toBe(415);
    expect((await post("/api/run", "{nope")).status).toBe(400);
    expect((await post("/api/run", { only: "x".repeat(300_000) })).status).toBe(413);
    // Grand groupe choisi dans le canevas : lu en entier, puis refusé pour sa page inconnue.
    const pages = Array.from({ length: 1000 }, (_, i) => `fr/desktop/a-long-route-name-${i}`);
    expect((await post("/api/refresh", { report: "none", pages })).status).toBe(400);
  });

  it("refuses options that the CLI would refuse, with its message", async () => {
    const res = await post("/api/run", { locales: ["de"] });
    expect(res.status).toBe(400);
    expect(res.json()).toEqual({ error: "--locale: fr, en or all" });
    expect((await post("/api/run", { scale: 4 })).status).toBe(400);
    expect((await post("/api/run", { name: "!!!" })).status).toBe(400);
  });

  it("gives the launcher info, with the latest report", async () => {
    const info = (await request("/api/launcher")).json() as LauncherInfo;
    expect(info).toMatchObject({
      version: 1,
      configFile: path.relative(tmp.dir, "/project/render-atlas.config.mjs"),
      locales: ["fr", "en"],
      viewports: ["desktop", "mobile"],
      scenarios: false,
      personas: [],
      defaults: {
        locales: ["fr"],
        viewports: ["desktop", "mobile"],
        personas: [],
        scale: 1,
        statesMax: 40,
        statesTime: 60,
      },
      run: null,
      latestReport: path.join("reports", "2026-12-01_10-00-00"),
    });
    expect((await request("/api/run")).status).toBe(404);
  });

  it("serves the launcher page at /, the Pages gallery at /pages/, never atlas-data.js", async () => {
    expect((await request("/")).body).toBe("<h1>launcher</h1>");
    expect((await request("/pages/")).body).toBe("<h1>pages</h1>");
    expect((await request("/pages/_next/app.js")).body).toBe("app");
    expect((await request("/atlas-data.js")).status).toBe(404);
    expect((await request("/pages/atlas-data.js")).status).toBe(404);
    expect((await request("/atlas/summary.json")).json()).toMatchObject({ run: "old" });
  });

  it("runs a capture: log, report line, done, then /atlas/ serves the new report", async () => {
    const started = await post("/api/run", { locales: ["en"], states: true, statesMax: 5 });
    expect(started.status).toBe(200);
    expect((started.json() as RunStatus).state).toBe("running");
    const run = await waitFor((r) => r.state !== "running");
    expect(run).toMatchObject({
      state: "done",
      exitCode: 0,
      reportDir: path.join("reports", "2026-12-08_10-00-00"),
    });
    expect(run.command).toBe("render-atlas capture --locale en --states --states-max 5");
    expect(run.log[0]).toBe(
      `[render-atlas] args ${JSON.stringify(["capture", "--locale", "en", "--states", "--states-max", "5", "--no-serve"])}`,
    );
    expect(run.log).toContain("a line on stderr");
    expect(run.logTotal).toBe(3);
    // Même log dans le terminal de `ui`, dès qu'il arrive.
    expect(terminal.slice(0, 3)).toEqual(run.log);
    const tail = (await request("/api/run?since=2")).json() as RunStatus;
    expect(tail).toMatchObject({ logStart: 2, logTotal: 3 });
    expect(tail.log).toHaveLength(1);
    expect((await request("/atlas/summary.json")).json()).toMatchObject({ run: "new" });
  });

  it("serves the running capture under /atlas/ with x-atlas-live, then keeps the stopped report", async () => {
    await post("/api/run", { only: "live" });
    const run = await waitFor((r) => r.log.some((l) => l.includes("captures")));
    expect(run.reportDir).toBe(path.join("reports", "2026-12-08_11-00-00"));
    expect(launcher.live()).toBe(true);
    const during = await request("/atlas/summary.json");
    expect(during.json()).toMatchObject({ run: "live" });
    expect(during.headers["x-atlas-live"]).toBe("1");
    await post("/api/stop", {});
    await waitFor((r) => r.state === "stopped");
    expect(launcher.live()).toBe(false);
    const after = await request("/atlas/summary.json");
    expect(after.headers["x-atlas-live"]).toBeUndefined();
    expect(after.json()).toMatchObject({ run: "stopped" });
    const history = (await request("/api/reports")).json() as ReportHistory;
    expect(history.current).toBe("2026-12-08_11-00-00");
    expect(history.reports[0]).toMatchObject({ id: history.current, interrupted: true });
    expect(history.reports).toHaveLength(3);
  });

  it("serves the running capture of a persona too", async () => {
    await post("/api/run", { only: "live-persona" });
    await waitFor((r) => r.log.some((l) => l.includes("captures")));
    const during = await request("/atlas/summary.json");
    expect(during.json()).toMatchObject({ run: "persona" });
    expect(during.headers["x-atlas-report"]).toBe("2026-12-08_12-00-00");
    await post("/api/stop", {});
    await waitFor((r) => r.state === "stopped");
  });

  it("does not mark the last report live while a new capture starts", async () => {
    await post("/api/run", { only: "slow" });
    await waitFor((r) => r.log.some((l) => l.includes("waiting")));
    // Rapport d'une capture tuée (sans summary.json) : le cas le plus proche d'une capture en cours.
    const history = (await request("/api/reports")).json() as ReportHistory;
    expect(history.current).toBe("2026-12-08_12-00-00");
    expect(history.reports.filter((r) => r.live)).toEqual([]);
    const file = await request(`/reports/${history.current}/summary.json`);
    expect(file.status).toBe(200);
    expect(file.headers["x-atlas-live"]).toBeUndefined();
    // `/atlas/` suit la capture : la galerie continue de le relire.
    const current = await request("/atlas/summary.json");
    expect(current.headers["x-atlas-live"]).toBe("1");
    expect(current.json()).toMatchObject({ interrupted: true });
    await post("/api/stop", {});
    await waitFor((r) => r.state === "stopped");
  });

  it("refuses to refresh an unknown report or page, or when nothing changed", async () => {
    const pages = ["en/desktop/a", "en/desktop/kept"].map((id) => id.split("/"));
    writeFile(
      tmp.dir,
      "reports/refresh/summary.json",
      JSON.stringify({
        run: "refresh",
        startedAt: "2026-11-01T10:00:00.000Z",
        results: pages.map(([locale, viewport, routeKey]) => ({ locale, viewport, routeKey })),
      }),
    );
    for (const body of [
      {},
      { report: "nope" },
      { report: "../reports/refresh" },
      { report: "refresh" },
      { report: "refresh", pages: [] },
      { report: "refresh", pages: "en/desktop/a" },
      { report: "refresh", pages: ["--config=x"] },
      ...[[], "hover", ["rest"], ["hover", "--config=x"], ["hover,focus"], [["hover"]]].map(
        (variants) => ({ report: "refresh", pages: ["en/desktop/a"], variants }),
      ),
    ])
      expect((await post("/api/refresh", body)).status, JSON.stringify(body)).toBe(400);
    expect(
      (await post("/api/refresh", { report: "refresh" }, { origin: "http://evil.example" })).status,
    ).toBe(403);
  });

  it("refreshes a page of an older report, without changing the current one", async () => {
    const before = ((await request("/api/reports")).json() as ReportHistory).current;
    const started = await post("/api/refresh", { report: "refresh", pages: ["en/desktop/a"] });
    expect((started.json() as RunStatus).refresh).toEqual({
      report: "refresh",
      pages: ["en/desktop/a"],
      done: 0,
      state: "running",
    });
    // Pas une capture en direct : la galerie garde ses images.
    expect(launcher.live()).toBe(false);
    expect((await post("/api/refresh", { report: "refresh", pages: [] })).status).toBe(409);
    const run = await waitFor((r) => r.state !== "running");
    expect(run).toMatchObject({
      state: "done",
      refresh: { done: 1, updated: ["en/desktop/a"], dir: "_refresh/one", state: "done" },
    });
    expect(run.command).toBe("render-atlas refresh reports/refresh en/desktop/a");
    expect(((await request("/api/reports")).json() as ReportHistory).current).toBe(before);
  });

  it("adds the chosen states to a page", async () => {
    await post("/api/refresh", {
      report: "refresh",
      pages: ["en/desktop/a"],
      variants: ["hover", "open", "hover"],
    });
    const run = await waitFor((r) => r.state !== "running");
    expect(run.command).toBe(
      "render-atlas refresh reports/refresh en/desktop/a --variants hover,open",
    );
    expect(run.refresh).toMatchObject({ updated: ["en/desktop/a"], state: "done" });
  });

  it("undoes and redoes the last change of a report", async () => {
    const undo = (body: object) => post("/api/undo", body);
    expect((await undo({ report: "refresh", action: "drop" })).status).toBe(400);
    expect((await undo({ report: "../refresh", action: "undo" })).status).toBe(400);
    expect(
      (
        await post(
          "/api/undo",
          { report: "refresh", action: "undo" },
          { origin: "http://evil.example" },
        )
      ).status,
    ).toBe(403);
    expect((await undo({ report: "refresh", action: "undo" })).json()).toEqual({ label: null });

    const dir = path.join(tmp.dir, "reports/refresh");
    const summary = () => readFileSync(path.join(dir, "summary.json"), "utf8");
    const before = summary();
    beginStep(dir, "Variants (hover) · 1 page");
    writeFileSync(path.join(dir, "summary.json"), `${before} `);
    const label = "Variants (hover) · 1 page";
    expect((await undo({ report: "refresh", action: "undo" })).json()).toEqual({ label });
    expect(summary()).toBe(before);
    expect((await undo({ report: "refresh", action: "redo" })).json()).toEqual({ label });
    expect(summary()).toBe(`${before} `);
    await undo({ report: "refresh", action: "undo" });
  });

  it("removes variants from a report, for known words only", async () => {
    const remove = (body: object) => post("/api/remove", { report: "refresh", ...body });
    for (const body of [
      { pages: ["a"] },
      { pages: "a", variants: ["hover"] },
      { pages: ["a"], variants: ["--config"] },
      { pages: ["a"], variants: ["hover"], report: "../refresh" },
    ])
      expect((await remove(body)).status).toBe(400);
    expect((await remove({ pages: ["a"], variants: ["hover"] })).json()).toEqual({ label: null });
  });

  it("gives the reason of a refresh that kept the previous image", async () => {
    await post("/api/refresh", { report: "refresh", pages: ["en/desktop/kept"] });
    await waitFor((r) => r.state !== "running");
    expect(launcher.activity().refresh).toMatchObject({
      state: "failed",
      error: "en/desktop/kept kept its previous image: HTTP 500",
    });
  });

  it("marks a failed capture", async () => {
    await post("/api/run", { only: "fail" });
    expect(await waitFor((r) => r.state !== "running")).toMatchObject({
      state: "failed",
      exitCode: 1,
    });
  });

  it("allows one run at a time (409), and stops it with SIGINT", async () => {
    expect((await post("/api/run", { only: "slow" })).status).toBe(200);
    await waitFor((r) => r.log.includes("[render-atlas] waiting"));
    expect((await post("/api/run", {})).status).toBe(409);
    expect((await post("/api/stop", "")).status).toBe(200);
    const run = await waitFor((r) => r.state !== "running");
    expect(run).toMatchObject({ state: "stopped", exitCode: 130 });
    expect(run.log).toContain("[render-atlas] session revoked");
  });

  it("serves a newer report made in another terminal, but follows its own run first", async () => {
    writeFile(
      tmp.dir,
      "reports/2026-12-20_10-00-00/summary.json",
      JSON.stringify({ run: "terminal", results: [{ file: "a.png" }] }),
    );
    const other = await request("/atlas/summary.json");
    expect(other.json()).toMatchObject({ run: "terminal" });
    expect(other.headers["x-atlas-report"]).toBe("2026-12-20_10-00-00");
    const history = (await request("/api/reports")).json() as ReportHistory;
    expect(history.current).toBe("2026-12-20_10-00-00");
    const info = (await request("/api/launcher")).json() as LauncherInfo;
    expect(info.latestReport).toBe(path.join("reports", "2026-12-20_10-00-00"));
    // Une version choisie reste la même.
    const chosen = await request("/reports/2026-12-01_10-00-00/summary.json");
    expect(chosen.json()).toMatchObject({ run: "old" });

    await post("/api/run", { only: "live-persona" });
    await waitFor((r) => r.log.some((l) => l.includes("captures")));
    const own = await request("/atlas/summary.json");
    expect(own.headers["x-atlas-report"]).toBe("2026-12-08_12-00-00");
    await post("/api/stop", {});
    await waitFor((r) => r.state === "stopped");
  });
});
