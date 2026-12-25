import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { personaDir, type Job } from "../../../../src/capture/jobs.js";
import type { CaptureOptions } from "../../../../src/capture/options.js";
import { runCapture } from "../../../../src/capture/run.js";
import type { AtlasConfig, Persona, Session } from "../../../../src/config/types.js";
import type { Summary } from "../../../../src/report/types.js";
import { makeConfig, makeTempDir } from "../../helpers.js";

// Pas de vrai navigateur : chaque capture est notée dans `events`, dans l'ordre.
const events: string[] = [];
let onCapture: (() => Promise<void>) | null = null;

vi.mock("../../../../src/capture/browser.js", () => ({
  launchBrowser: async () => ({ close: async () => undefined }),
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
    };
  },
}));

const temps: Array<() => void> = [];
afterEach(() => {
  events.length = 0;
  onCapture = null;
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
