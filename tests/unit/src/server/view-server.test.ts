import { mkdirSync, readdirSync, readlinkSync, symlinkSync } from "node:fs";
import http from "node:http";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  galleryPath,
  launcherPath,
  resolveInside,
  startViewServer,
} from "../../../../src/server/view-server.js";
import type { ReportHistory } from "../../../../src/report/history-types.js";
import { makeTempDir, writeFile } from "../../helpers.js";

// Arbo partagée : un secret à côté des dossiers servis, pour vérifier qu'il ne sort jamais.
const tmp = makeTempDir();
const viewerDir = path.join(tmp.dir, "viewer");
const outDir = path.join(tmp.dir, "reports");
const reportDir = path.join(outDir, "2026-12-05_10-00-00");

beforeAll(() => {
  writeFile(tmp.dir, "secret.txt", "secret");
  writeFile(viewerDir, "index.html", "<h1>viewer</h1>");
  writeFile(viewerDir, "route.html", "<h1>route</h1>");
  writeFile(viewerDir, "atlas-data.js", "window.__ATLAS_DATA__ = {};");
  writeFile(viewerDir, "docs/index.html", "<h1>docs</h1>");
  writeFile(viewerDir, "canvas/index.html", "<h1>canvas</h1>");
  writeFile(viewerDir, "run/index.html", "<h1>launcher</h1>");
  writeFile(viewerDir, "_next/app.js", "app");
  writeFile(reportDir, "summary.json", JSON.stringify({ version: 1 }));
});

afterAll(() => tmp.cleanup());

describe("resolveInside", () => {
  it("returns a file of the folder", () => {
    expect(resolveInside(viewerDir, "/route.html")).toBe(path.join(viewerDir, "route.html"));
  });

  it("returns index.html for a folder and for the root", () => {
    expect(resolveInside(viewerDir, "/docs")).toBe(path.join(viewerDir, "docs/index.html"));
    expect(resolveInside(viewerDir, "/")).toBe(path.join(viewerDir, "index.html"));
  });

  it("returns x.html for x", () => {
    expect(resolveInside(viewerDir, "/route")).toBe(path.join(viewerDir, "route.html"));
  });

  it("returns null for a missing file", () => {
    expect(resolveInside(viewerDir, "/missing")).toBeNull();
  });

  it("never leaves the folder", () => {
    expect(resolveInside(viewerDir, "/../secret.txt")).toBeNull();
    expect(resolveInside(viewerDir, "/%2e%2e/secret.txt")).toBeNull();
    expect(resolveInside(viewerDir, "/..%2fsecret.txt")).toBeNull();
  });

  it("never follows a link out of the folder", () => {
    const dir = path.join(tmp.dir, "links");
    mkdirSync(dir);
    symlinkSync(path.join(tmp.dir, "secret.txt"), path.join(dir, "leak.json"));
    expect(resolveInside(dir, "/leak.json")).toBeNull();
  });

  it("returns null for a bad encoding", () => {
    expect(resolveInside(viewerDir, "/%E0%A4%A")).toBeNull();
  });
});

describe("launcherPath", () => {
  it("serves the launcher page at the root", () => {
    expect(launcherPath("/")).toBe("/run/index.html");
    expect(launcherPath("/index.html")).toBe("/run/index.html");
  });

  it("serves the Pages gallery under /pages/, and its relative _next files", () => {
    expect(launcherPath("/pages/")).toBe("/");
    expect(launcherPath("/pages")).toBe("/");
    expect(launcherPath("/pages/_next/static/a.js")).toBe("/_next/static/a.js");
    expect(launcherPath("/states/_next/static/a.js")).toBe("/_next/static/a.js");
    expect(launcherPath("/states/")).toBe("/states/");
  });

  it("never serves atlas-data.js: the viewer reads /atlas/*.json", () => {
    expect(launcherPath("/atlas-data.js")).toBeNull();
    expect(launcherPath("/pages/atlas-data.js")).toBeNull();
  });
});

describe("galleryPath", () => {
  it("keeps the addresses of the report pages, and the Pages view at the root", () => {
    expect(galleryPath("/")).toBe("/");
    expect(galleryPath("/index.html")).toBe("/index.html");
    expect(galleryPath("/pages/")).toBe("/");
    expect(galleryPath("/canvas.html")).toBe("/canvas/index.html");
    expect(galleryPath("/states.html")).toBe("/states/index.html");
    expect(galleryPath("/scenarios.html")).toBe("/scenarios/index.html");
    expect(galleryPath("/canvas/_next/app.js")).toBe("/_next/app.js");
    expect(galleryPath("/canvas/atlas-data.js")).toBeNull();
  });
});

describe("startViewServer", () => {
  let server: http.Server;
  let port = 0;

  beforeAll(async () => {
    server = await startViewServer({ reportDir, viewerDir, port: 0 });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    port = address.port;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  // http.get envoie le chemin tel quel : fetch normaliserait les ../ avant l'envoi.
  function get(
    urlPath: string,
  ): Promise<{ status: number; type: string; cache: string; body: string }> {
    return new Promise((resolve, reject) => {
      http
        .get({ host: "127.0.0.1", port, path: urlPath }, (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk: string) => (body += chunk));
          res.on("end", () =>
            resolve({
              status: res.statusCode ?? 0,
              type: String(res.headers["content-type"]),
              cache: String(res.headers["cache-control"]),
              body,
            }),
          );
        })
        .on("error", reject);
    });
  }

  it("serves the summary under /atlas/ without cache", async () => {
    const res = await get("/atlas/summary.json");
    expect(res.status).toBe(200);
    expect(res.type).toBe("application/json; charset=utf-8");
    expect(res.cache).toBe("no-store");
    expect(JSON.parse(res.body)).toEqual({ version: 1 });
  });

  it("serves the viewer page", async () => {
    const res = await get("/");
    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html; charset=utf-8");
    // Relue à chaque visite : `/` change entre `ui` et `view`, sur la même adresse.
    expect(res.cache).toBe("no-cache");
    expect(res.body).toBe("<h1>viewer</h1>");
    expect((await get("/route")).body).toBe("<h1>route</h1>");
  });

  it("serves the package viewer: old addresses, _next, never atlas-data.js nor the launcher", async () => {
    expect((await get("/canvas.html")).body).toBe("<h1>canvas</h1>");
    expect((await get("/canvas/?report=x")).body).toBe("<h1>canvas</h1>");
    const js = await get("/canvas/_next/app.js");
    expect(js).toMatchObject({ body: "app", cache: "public, max-age=300" });
    expect((await get("/atlas-data.js?t=1")).status).toBe(404);
    expect((await get("/run/")).status).toBe(404);
  });

  it("survives a broken URL", async () => {
    expect((await get("//")).status).toBe(400);
    expect((await get("/")).status).toBe(200);
  });

  it("answers 404 for a missing file", async () => {
    const res = await get("/atlas/missing.png");
    expect(res.status).toBe(404);
    expect(res.body).toBe("Not found");
  });

  it("answers 404 under /atlas/ when the report folder function gives null", async () => {
    const empty = await startViewServer({ reportDir: () => null, viewerDir, port: 0 });
    const address = empty.address();
    if (!address || typeof address === "string") throw new Error("no port");
    const status = await new Promise<number>((resolve, reject) =>
      http
        .get({ host: "127.0.0.1", port: address.port, path: "/atlas/summary.json" }, (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        })
        .on("error", reject),
    );
    await new Promise<void>((resolve) => empty.close(() => resolve()));
    expect(status).toBe(404);
  });

  it("serves the JSON of a running capture from atlas-data.js, with x-atlas-live", async () => {
    const liveDir = path.join(outDir, "2026-12-08_14-00-00");
    writeFile(
      liveDir,
      "atlas-data.js",
      `window.__ATLAS_DATA__ = ${JSON.stringify({ "summary.json": { version: 1, live: "a\u003cb" }, __live: true })};\n`,
    );
    let live = true;
    const server = await startViewServer({
      reportDir: () => liveDir,
      viewerDir,
      port: 0,
      live: () => live,
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    const fetchLive = (urlPath: string) =>
      new Promise<{ status: number; live?: string; body: string }>((resolve, reject) =>
        http
          .get({ host: "127.0.0.1", port: address.port, path: urlPath }, (res) => {
            let body = "";
            res.on("data", (c: Buffer) => (body += c.toString()));
            res.on("end", () =>
              resolve({
                status: res.statusCode ?? 0,
                live: res.headers["x-atlas-live"] as string | undefined,
                body,
              }),
            );
          })
          .on("error", reject),
      );
    try {
      const summary = await fetchLive("/atlas/summary.json");
      expect(summary).toMatchObject({ status: 200, live: "1" });
      expect(JSON.parse(summary.body)).toEqual({ version: 1, live: "a<b" });
      // JSON absent du run : 404, mais toujours marqué live (la galerie continue de relire).
      expect(await fetchLive("/atlas/states.json")).toMatchObject({ status: 404, live: "1" });
      live = false;
      expect((await fetchLive("/atlas/summary.json")).live).toBeUndefined();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("refuses a path traversal", async () => {
    for (const urlPath of [
      "/atlas/../../secret.txt",
      "/atlas/%2e%2e/%2e%2e/secret.txt",
      "/atlas/..%2f..%2fsecret.txt",
    ]) {
      const res = await get(urlPath);
      expect(res.status, urlPath).toBe(404);
      expect(res.body).not.toContain("secret");
    }
  });
});

describe("startViewServer: history", () => {
  const dir = path.join(tmp.dir, "history");
  const reports = path.join(dir, "reports");
  const summary = (startedAt: string, more: object = {}) =>
    JSON.stringify({ version: 1, startedAt, results: [{ file: "a.png" }], ...more });
  let server: http.Server;
  let port = 0;
  let live = false;

  beforeAll(async () => {
    writeFile(reports, "one/summary.json", summary("2026-12-01T10:00:00.000Z", { name: "One" }));
    writeFile(reports, "one/fr/desktop/a b.png", "png");
    writeFile(reports, "one/index.html", "<h1>old page</h1>");
    writeFile(reports, "one/atlas-data.js", "window.__ATLAS_DATA__ = {};");
    writeFile(
      reports,
      "two/atlas-data.js",
      `window.__ATLAS_DATA__ = ${JSON.stringify({ "summary.json": { startedAt: "2026-12-02T10:00:00.000Z", results: [{ file: "b.png" }] }, "states.json": { items: [] }, __live: true })};`,
    );
    writeFile(reports, "not-a-report/data.json", "{}");
    // Rapport hors de `outDir`, atteint par un lien : jamais servi.
    writeFile(dir, "outside/summary.json", summary("2026-12-03T10:00:00.000Z"));
    symlinkSync(path.join(dir, "outside"), path.join(reports, "link"));
    symlinkSync(path.join(dir, "outside/summary.json"), path.join(reports, "one/leak.json"));
    server = await startViewServer({
      reportDir: path.join(reports, "two"),
      outDir: reports,
      viewerDir,
      port: 0,
      live: () => live,
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    port = address.port;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const request = (urlPath: string, options: http.RequestOptions = {}) =>
    new Promise<{ status: number; body: string; live: unknown; type: unknown }>(
      (resolve, reject) => {
        http
          .request({ host: "127.0.0.1", port, path: urlPath, ...options }, (res) => {
            let body = "";
            res.on("data", (c: Buffer) => (body += c.toString()));
            res.on("end", () =>
              resolve({
                status: res.statusCode ?? 0,
                body,
                live: res.headers["x-atlas-live"],
                type: res.headers["content-type"],
              }),
            );
          })
          .on("error", reject)
          .end();
      },
    );

  it("lists the reports, the latest first, with the current one", async () => {
    const res = await request("/api/reports");
    expect(res.status).toBe(200);
    const history = JSON.parse(res.body) as ReportHistory;
    expect(history).toMatchObject({ version: 1, current: "two" });
    expect(history.reports.map((r) => [r.id, r.name, r.interrupted])).toEqual([
      ["two", undefined, true],
      ["one", "One", undefined],
    ]);
  });

  it("gives the outdated images of a report, none without fingerprint, 404 for an unknown one", async () => {
    writeFile(dir, "app/page.tsx", "after");
    writeFile(
      reports,
      "one/sources.json",
      JSON.stringify({
        version: 1,
        root: "../..",
        appDir: "app",
        files: [["app/page.tsx", "before"]],
        sets: [[0]],
        pages: { "fr/desktop/index": { route: "/", locale: "fr", set: 0 } },
      }),
    );
    const one = await request("/api/stale?report=one");
    expect(JSON.parse(one.body)).toMatchObject({
      report: "one",
      pages: { "fr/desktop/index": { total: 1 } },
      causes: [{ file: "app/page.tsx", change: "changed", pages: 1 }],
    });
    // `view` : rien pour lancer une capture, donc pas d'action dans la galerie.
    expect(JSON.parse(one.body)).not.toHaveProperty("launcher");
    // Sans `report` : le rapport courant.
    expect(JSON.parse((await request("/api/stale")).body)).toMatchObject({
      report: "two",
      pages: {},
    });
    for (const id of ["nope", "link", "..", "..%2Foutside"])
      expect((await request(`/api/stale?report=${id}`)).status, id).toBe(404);
    expect(
      (await request("/api/stale", { headers: { host: `evil.example:${port}` } })).status,
    ).toBe(403);
    expect((await request("/api/stale", { method: "POST" })).status).toBeGreaterThanOrEqual(400);
  });

  it("serves the JSON and PNG files of any report", async () => {
    const res = await request("/reports/one/summary.json");
    expect(JSON.parse(res.body)).toMatchObject({ name: "One" });
    expect(res.live).toBeUndefined();
    expect(await request("/reports/one/fr/desktop/a%20b.png")).toMatchObject({
      status: 200,
      body: "png",
      type: "image/png",
    });
    expect((await request("/reports/one/summary.json", { method: "HEAD" })).status).toBe(200);
  });

  it("reads the JSON of a killed capture in atlas-data.js, marked interrupted", async () => {
    for (const root of ["/reports/two", "/atlas"]) {
      const res = await request(`${root}/summary.json`);
      expect(JSON.parse(res.body), root).toMatchObject({ interrupted: true });
      expect((await request(`${root}/states.json`)).body).toBe('{"items":[]}');
      expect((await request(`${root}/scenarios.json`)).status).toBe(404);
    }
  });

  it("marks the running capture live, under /atlas/ and /reports/", async () => {
    live = true;
    try {
      const res = await request("/reports/two/summary.json");
      expect(res.live).toBe("1");
      expect(JSON.parse(res.body)).not.toHaveProperty("interrupted");
      expect((await request("/reports/one/summary.json")).live).toBeUndefined();
      const { reports: list } = JSON.parse((await request("/api/reports")).body) as ReportHistory;
      expect(list[0]).toMatchObject({ id: "two", live: true });
      expect(list[0]).not.toHaveProperty("interrupted");
    } finally {
      live = false;
    }
  });

  it("serves nothing else of the disk", async () => {
    for (const urlPath of [
      "/reports/link/summary.json",
      "/reports/one/leak.json",
      "/reports/not-a-report/data.json",
      "/reports/missing/summary.json",
      "/reports/../outside/summary.json",
      "/reports/%2e%2e/outside/summary.json",
      "/reports/..%2Foutside/summary.json",
      "/reports/one%2F..%2F..%2Foutside/summary.json",
      "/reports/one/..%2F..%2F..%2Foutside%2Fsummary.json",
      "/reports/one%00/summary.json",
      "/reports/%E0%A4%A/summary.json",
      "/reports/one/index.html",
      "/reports/one/atlas-data.js",
      "/reports/one",
      "/reports/",
    ])
      expect((await request(urlPath)).status, urlPath).toBe(404);
  });

  it("names the report of the /atlas/ data, so its images stay the same version", async () => {
    const headers = () =>
      new Promise<http.IncomingHttpHeaders>((resolve, reject) => {
        http
          .get({ host: "127.0.0.1", port, path: "/atlas/summary.json" }, (res) => {
            res.resume();
            resolve(res.headers);
          })
          .on("error", reject);
      });
    expect((await headers())["x-atlas-report"]).toBe("two");
  });

  // Une galerie qui défile abandonne beaucoup d'images : sans fermeture, le serveur finit à court.
  it.runIf(process.platform === "linux")("closes the file of an abandoned image", async () => {
    const file = writeFile(reports, "one/big.png", "x".repeat(20_000_000));
    const open = () =>
      readdirSync("/proc/self/fd").filter((fd) => {
        try {
          return readlinkSync(`/proc/self/fd/${fd}`) === file;
        } catch {
          return false;
        }
      }).length;
    await new Promise<void>((resolve, reject) => {
      const req = http.get({ host: "127.0.0.1", port, path: "/reports/one/big.png" }, (res) => {
        res.once("data", () => {
          expect(open()).toBe(1);
          req.destroy();
          resolve();
        });
        res.on("error", () => undefined);
      });
      req.on("error", reject);
    });
    await expect.poll(open).toBe(0);
  });

  it("refuses another Host (DNS rebinding) and any write", async () => {
    const headers = { host: "evil.example" };
    expect((await request("/api/reports", { headers })).status).toBe(403);
    expect((await request("/reports/one/summary.json", { headers })).status).toBe(403);
    expect((await request("/atlas/summary.json", { headers })).status).toBe(403);
    expect((await request("/api/reports", { method: "DELETE" })).status).toBe(405);
    expect((await request("/reports/one/summary.json", { method: "PUT" })).status).toBe(405);
  });
});
