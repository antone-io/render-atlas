import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { personaDir, type Job } from "../../../../src/capture/jobs.js";
import type { CaptureOptions } from "../../../../src/capture/options.js";
import { runCapture } from "../../../../src/capture/run.js";
import type { AtlasConfig, Persona, Session } from "../../../../src/config/types.js";
import type { SourcesJson } from "../../../../src/report/sources-types.js";
import type { PageResult, Summary } from "../../../../src/report/types.js";
import { findLatestReport } from "../../../../src/server/reports.js";
import { stalePages } from "../../../../src/sources/stale.js";
import { makeConfig, makeTempDir, writeFile } from "../../helpers.js";

// Pas de vrai navigateur : chaque capture est notée dans `events`, dans l'ordre.
const events: string[] = [];
let onCapture: (() => Promise<void>) | null = null;
let onClose: (() => Promise<void>) | null = null;
let resultOf: ((job: Job) => Partial<PageResult>) | null = null;

vi.mock("../../../../src/capture/browser.js", () => ({
  launchBrowser: async () => ({
    close: async () => {
      events.push("browser closed");
      await onClose?.();
    },
  }),
  makeContext: async () => ({ close: async () => undefined }),
}));

vi.mock("../../../../src/capture/page.js", () => ({
  capturePage: async (_context: unknown, job: Job) => {
    events.push(`capture ${job.persona ?? "-"} ${job.route}`);
    await onCapture?.();
    const { guest: _guest, ...base } = job;
    return {
      ...base,
      file: path.join(...personaDir(job), job.locale, job.viewport, `${job.routeKey}.png`),
      ok: true,
      warnings: [],
      ms: 1,
      ...resultOf?.(job),
    };
  },
}));

const temps: Array<() => void> = [];
afterEach(() => {
  events.length = 0;
  onCapture = null;
  onClose = null;
  resultOf = null;
  for (const cleanup of temps.splice(0)) cleanup();
});

function setup(overrides: Partial<AtlasConfig> = {}) {
  const { dir, cleanup } = makeTempDir();
  temps.push(cleanup);
  let next = 0;
  const config = makeConfig({
    outDir: dir,
    routes: [{ path: "/" }, { path: "/login" }],
    guestRoutes: ["/login"],
    session: {
      async create(persona?: Persona) {
        events.push(`create ${persona?.id ?? "-"}`);
        return { id: `s${++next}`, persona: persona?.id ?? "-" };
      },
      async revoke(session: Session) {
        events.push(`revoke ${String(session.persona)}`);
        return true;
      },
    },
    data: (session, persona) => {
      events.push(`data ${persona?.id ?? "-"} ${String(session?.id)}`);
      return {};
    },
    auth: (session, _data, context) => {
      events.push(`auth ${context.persona?.id ?? "-"} ${String(session?.id)}`);
      return {};
    },
    ...overrides,
  });
  return config;
}

const options = (personas: string[]): CaptureOptions => ({
  only: "",
  locales: ["default"],
  viewports: ["desktop"],
  workers: 1,
  scale: 1,
  states: null,
  scenarios: false,
  personas,
});

const readSummary = (outDir: string) =>
  JSON.parse(readFileSync(path.join(outDir, "summary.json"), "utf8")) as Summary;

/** Visionneuse minimale : les pages du rapport sont écrites comme en vrai. */
function fakeViewer(): string {
  const { dir, cleanup } = makeTempDir();
  temps.push(cleanup);
  for (const page of ["index", "states/index", "scenarios/index", "canvas/index"])
    writeFile(dir, `${page}.html`, "<html></html>");
  writeFile(dir, "_next/app.js", "app");
  return dir;
}

describe("runCapture with personas", () => {
  it("creates, uses and revokes one session per persona, in order", async () => {
    const config = setup({ personas: [{ id: "admin" }, { id: "free", label: "Free" }] });
    await runCapture(config, options(["admin", "free"]), () => undefined);
    expect(events).toEqual([
      "create admin",
      "data admin s1",
      "auth admin s1",
      "capture admin /",
      // Page invité : contexte sans auth.
      "capture admin /login",
      "revoke admin",
      "create free",
      "data free s2",
      "auth free s2",
      // Pages invité : avec la première persona seulement.
      "capture free /",
      "revoke free",
      "browser closed",
    ]);
  });

  it("writes the persona in summary.json and files under <persona>/", async () => {
    const config = setup({ personas: [{ id: "admin" }, { id: "free", label: "Free" }] });
    const { outDir, summary } = await runCapture(
      config,
      options(["admin", "free"]),
      () => undefined,
    );
    const written = readSummary(outDir);
    expect(written).toEqual(JSON.parse(JSON.stringify(summary)));
    expect(written.options.personas).toEqual(["admin", "free"]);
    expect(written.personas).toEqual([
      { id: "admin", label: "admin" },
      { id: "free", label: "Free" },
    ]);
    expect(written.results.map((r) => [r.persona, r.file])).toEqual([
      ["admin", "admin/default/desktop/index.png"],
      ["free", "free/default/desktop/index.png"],
      ["admin", "admin/default/desktop/login.png"],
    ]);
    expect(written.order).toEqual(["index", "login"]);
  });

  it("revokes the current session on stop (Ctrl+C) and starts no other persona", async () => {
    const config = setup({ personas: [{ id: "admin" }, { id: "free" }] });
    let stop: (() => Promise<void>) | null = null;
    onCapture = async () => {
      if (events.filter((e) => e.startsWith("capture")).length === 1) await stop?.();
    };
    await runCapture(
      config,
      options(["admin", "free"]),
      () => undefined,
      (cleanup) => (stop = cleanup),
    );
    expect(events.filter((e) => /^(create|revoke)/.test(e))).toEqual([
      "create admin",
      "revoke admin",
    ]);
  });

  it("keeps one session and no persona field without personas", async () => {
    const config = setup();
    const { outDir } = await runCapture(config, options([]), () => undefined);
    expect(events.filter((e) => /^(create|revoke)/.test(e))).toEqual(["create -", "revoke -"]);
    const written = readSummary(outDir);
    expect(written).not.toHaveProperty("personas");
    expect(written.options).not.toHaveProperty("personas");
    expect(written.results.map((r) => r.file)).toEqual([
      "default/desktop/index.png",
      "default/desktop/login.png",
    ]);
    expect(written.results[0]).not.toHaveProperty("persona");
  });
});

describe("runCapture with screenshotRoutes", () => {
  it("warns about a pattern that matches no route", async () => {
    const config = setup({ screenshotRoutes: { "/": { scroll: true }, "/abuot": {} } });
    const lines: string[] = [];
    await runCapture(config, options([]), (line) => lines.push(line));
    expect(lines.filter((l) => l.includes("screenshotRoutes"))).toEqual([
      '[render-atlas] ⚠ screenshotRoutes["/abuot"] matches no route',
    ]);
  });
});

describe("runCapture with mocks", () => {
  it("warns about a key that matches no route", async () => {
    const mocks = { GetSite: { data: {} } };
    const lines: string[] = [];
    const config = setup({ mocks: { "/": mocks, "/lgoin": mocks } });
    await runCapture(config, options([]), (line) => lines.push(line));
    expect(lines.filter((l) => l.includes("mocks"))).toEqual([
      '[render-atlas] ⚠ mocks["/lgoin"] matches no route',
    ]);
  });
});

describe("runCapture stopped before the end", () => {
  const FOUR = [{ path: "/a" }, { path: "/b" }, { path: "/c" }, { path: "/d" }];

  it("keeps the captures already done: summary first, then browser and session", async () => {
    const config = setup({ routes: FOUR, guestRoutes: [] });
    let stop: (() => Promise<void>) | null = null;
    let atClose: Summary | null = null;
    onClose = async () => {
      atClose = readSummary(findLatestReport(config.outDir)!);
    };
    onCapture = async () => {
      // Pendant la troisième page : comme avec Ctrl+C, le navigateur se ferme sous elle.
      if (events.filter((e) => e.startsWith("capture")).length < 3) return;
      await Promise.all([stop!(), stop!()]);
      throw new Error("Target page, context or browser has been closed");
    };
    const { outDir, summary, pages } = await runCapture(
      config,
      { ...options([]), states: { max: 1, timeoutMs: 5000 }, scenarios: true, name: "Été 1" },
      () => undefined,
      (fn) => (stop = fn),
      fakeViewer(),
    );
    expect(path.basename(outDir)).toMatch(/^\d{4}-\d\d-\d\d_\d{4}_ete-1$/);
    const written = readSummary(outDir);
    expect(written).toEqual(JSON.parse(JSON.stringify(summary)));
    expect(atClose).toEqual(written);
    expect(written).toMatchObject({
      name: "Été 1",
      interrupted: true,
      counts: { ok: 2, failed: 0 },
    });
    expect(written.options).not.toHaveProperty("name");
    expect(written.results.map((r) => r.route)).toEqual(["/a", "/b"]);
    expect(existsSync(path.join(outDir, "states.json"))).toBe(true);
    expect(existsSync(path.join(outDir, "scenarios.json"))).toBe(true);
    expect(pages).toHaveLength(4);
    expect(readFileSync(path.join(outDir, "atlas-data.js"), "utf8")).not.toContain("__live");
    // Deux arrêts : une seule fermeture, une seule révocation, aucune page de plus.
    expect(events.filter((e) => /^(capture|revoke|browser)/.test(e))).toEqual([
      "capture - /a",
      "capture - /b",
      "capture - /c",
      "browser closed",
      "revoke -",
    ]);
  });

  it("revokes the session even when the browser does not close", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const config = setup({ routes: FOUR, guestRoutes: [] });
      let stop: (() => Promise<void>) | null = null;
      onClose = () => new Promise(() => undefined);
      onCapture = async () => {
        const stopped = stop!();
        await vi.advanceTimersByTimeAsync(4000);
        await stopped;
      };
      await runCapture(
        config,
        options([]),
        () => undefined,
        (fn) => (stop = fn),
      );
      expect(events).toContain("revoke -");
    } finally {
      vi.useRealTimers();
    }
  });

  it("writes no report when nothing is captured", async () => {
    const config = setup({ routes: FOUR, guestRoutes: [] });
    let stop: (() => Promise<void>) | null = null;
    onCapture = () => stop!();
    const { outDir, pages } = await runCapture(
      config,
      options([]),
      () => undefined,
      (fn) => (stop = fn),
      fakeViewer(),
    );
    expect(existsSync(path.join(outDir, "summary.json"))).toBe(false);
    expect(pages).toEqual([]);
    expect(findLatestReport(config.outDir)).toBeNull();
  });

  it("waits for a session being created, then revokes it", async () => {
    let stop: (() => Promise<void>) | null = null;
    let stopped: Promise<void> | null = null;
    const config = setup({
      session: {
        async create() {
          // Un signal arrive entre deux tours de boucle, jamais au milieu d'un appel.
          setImmediate(() => (stopped = stop!().then(() => void events.push("stopped"))));
          await new Promise((resolve) => setTimeout(resolve, 20));
          events.push("create");
          return { persona: "-" };
        },
        async revoke() {
          events.push("revoke");
          return true;
        },
      },
    });
    await expect(
      runCapture(
        config,
        options([]),
        () => undefined,
        (fn) => (stop = fn),
      ),
    ).rejects.toThrow("capture stopped");
    await stopped;
    expect(events).toEqual(["create", "revoke", "stopped"]);
    expect(readdirSync(config.outDir)).toEqual([]);
  });

  it("creates no session when stopped while the routes are read", async () => {
    let stop: (() => Promise<void>) | null = null;
    const config = setup({
      routes: async () => {
        await stop!();
        return FOUR;
      },
    });
    await expect(
      runCapture(
        config,
        options([]),
        () => undefined,
        (fn) => (stop = fn),
      ),
    ).rejects.toThrow("capture stopped");
    expect(events).toEqual([]);
  });

  it("keeps the captures when a later persona fails, and throws its error", async () => {
    const config = setup({
      personas: [{ id: "admin" }, { id: "free" }],
      data: (_session, persona) => {
        if (persona?.id === "free") throw new Error("no data for free");
        return {};
      },
    });
    await expect(runCapture(config, options(["admin", "free"]), () => undefined)).rejects.toThrow(
      "no data for free",
    );
    const written = readSummary(findLatestReport(config.outDir)!);
    expect(written.interrupted).toBe(true);
    expect(written.results.map((r) => r.persona)).toEqual(["admin", "admin"]);
    expect(events.filter((e) => e.startsWith("revoke"))).toEqual(["revoke admin", "revoke free"]);
  });

  it("never writes in the directory of another run of the same minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 5, 21, 30) });
    try {
      const config = setup({ routes: FOUR, guestRoutes: [] });
      const names = [];
      for (let i = 0; i < 3; i++) {
        vi.setSystemTime(Date.now() + 1000);
        const { outDir, summary } = await runCapture(config, options([]), () => undefined);
        expect(summary).not.toHaveProperty("interrupted");
        names.push(path.basename(outDir));
      }
      expect(names).toEqual(["2026-12-05_2130", "2026-12-05_2130-2", "2026-12-05_2130-3"]);
      expect(path.basename(findLatestReport(config.outDir)!)).toBe("2026-12-05_2130-3");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("runCapture: retry", () => {
  it("keeps the first image when the retry fails without one, takes the retry otherwise", async () => {
    const config = setup({ routes: [{ path: "/a" }, { path: "/b" }], guestRoutes: [] });
    const tries: Record<string, number> = {};
    resultOf = ({ route }) => {
      tries[route] = (tries[route] ?? 0) + 1;
      if (tries[route] === 1) return { warnings: ["JS error: first"] };
      return route === "/a" ? { file: null, ok: false, error: "timeout" } : {};
    };
    const { summary } = await runCapture(config, options([]), () => undefined);
    expect(tries).toEqual({ "/a": 2, "/b": 2 });
    expect(summary.results.map((r) => [r.file, r.ok, r.warnings])).toEqual([
      [path.join("default", "desktop", "a.png"), true, ["JS error: first"]],
      [path.join("default", "desktop", "b.png"), true, []],
    ]);
  });
});

describe("runCapture sources", () => {
  const sourcesOf = (outDir: string) =>
    JSON.parse(readFileSync(path.join(outDir, "sources.json"), "utf8")) as SourcesJson;

  it("writes the code of each page as it was before its capture", async () => {
    const { dir: root, cleanup } = makeTempDir();
    temps.push(cleanup);
    writeFile(root, "src/app/page.tsx", "before");
    const config = { ...setup({ routes: [{ path: "/" }], guestRoutes: [] }), root };
    // Fichier changé pendant la capture : l'image peut être l'ancienne, la page sera obsolète.
    onCapture = async () => void writeFile(root, "src/app/page.tsx", "after");
    const { outDir } = await runCapture(config, options([]), () => undefined);
    const json = sourcesOf(outDir);
    expect(json).toMatchObject({ version: 1, appDir: "src/app", sets: [[0]] });
    expect(Object.keys(json.pages)).toEqual(["default/desktop/index"]);
    expect(path.resolve(outDir, json.root)).toBe(root);
    expect(stalePages(outDir)).toEqual(["default/desktop/index"]);
  });

  it("tells during the capture that a page already captured is outdated", async () => {
    const { dir: root, cleanup } = makeTempDir();
    temps.push(cleanup);
    for (const name of ["a", "b"]) writeFile(root, `src/app/${name}/page.tsx`, "before");
    const routes = [{ path: "/a" }, { path: "/b" }];
    const config = { ...setup({ routes, guestRoutes: [] }), root };
    let live = "";
    let during: string[][] = [];
    onCapture = async () => {
      if (events.at(-1) !== "capture - /b") return;
      await expect
        .poll(() => existsSync(path.join(live, "sources.json")), { timeout: 4000 })
        .toBe(true);
      expect(existsSync(path.join(live, "summary.json"))).toBe(false);
      during = [stalePages(live)];
      writeFile(root, "src/app/a/page.tsx", "after");
      during.push(stalePages(live));
    };
    await runCapture(
      config,
      options([]),
      () => undefined,
      undefined,
      fakeViewer(),
      async (dir) => void (live = dir),
    );
    expect(during).toEqual([[], ["default/desktop/a"]]);
  });

  it("writes no sources.json when no page has a known source, or when it is off", async () => {
    const plain = await runCapture(setup(), options([]), () => undefined);
    expect(existsSync(path.join(plain.outDir, "sources.json"))).toBe(false);
    const { dir: root, cleanup } = makeTempDir();
    temps.push(cleanup);
    writeFile(root, "src/app/page.tsx", "x");
    const off = await runCapture(
      { ...setup({ sources: false }), root },
      options([]),
      () => undefined,
    );
    expect(existsSync(path.join(off.outDir, "sources.json"))).toBe(false);
  });
});
