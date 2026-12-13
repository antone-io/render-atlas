import http from "node:http";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  findLatestReport,
  launcherPath,
  readLiveData,
  resolveInside,
  startViewServer,
} from "../../../../src/server/view-server.js";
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
  writeFile(outDir, "2026-12-04_10-00-00/summary.json", "{}");
  writeFile(outDir, "2026-12-06_10-00-00/notes.txt", "no summary here");
  writeFile(reportDir, "summary.json", JSON.stringify({ version: 1 }));
});

afterAll(() => tmp.cleanup());

describe("readLiveData", () => {
  it("reads the data of atlas-data.js, null when the file is missing or broken", () => {
    const dir = path.join(tmp.dir, "live-read");
    writeFile(dir, "atlas-data.js", 'window.__ATLAS_DATA__ = {"summary.json":{"version":1}};\n');
    expect(readLiveData(dir)).toEqual({ "summary.json": { version: 1 } });
    expect(readLiveData(path.join(tmp.dir, "nowhere"))).toBeNull();
    writeFile(dir, "atlas-data.js", "window.__ATLAS_DATA__ = {broken");
    expect(readLiveData(dir)).toBeNull();
  });
});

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

describe("findLatestReport", () => {
  it("returns the last folder that has a summary.json", () => {
    expect(findLatestReport(outDir)).toBe(reportDir);
  });

  it("returns null when the folder does not exist", () => {
    expect(findLatestReport(path.join(tmp.dir, "nothing"))).toBeNull();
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
    expect(res.cache).toBe("public, max-age=300");
    expect(res.body).toBe("<h1>viewer</h1>");
    expect((await get("/route")).body).toBe("<h1>route</h1>");
  });

  it("serves atlas-data.js without cache: it changes during a live capture", async () => {
    const res = await get("/atlas-data.js?t=1");
    expect(res.status).toBe(200);
    expect(res.cache).toBe("no-store");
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
