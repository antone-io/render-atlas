import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";
import { afterEach, describe, expect, it } from "vitest";

import type { ResolvedConfig } from "../../../../src/config/load-config.js";
import { captureScenarios, writeScenariosJson } from "../../../../src/capture/scenarios.js";
import type { Job } from "../../../../src/capture/jobs.js";
import type { Scenario } from "../../../../src/capture/scenarios/types.js";

const BASE = "http://localhost:4987";
const PAGES: Record<string, string> = {
  "/fr/sites": `<h1>Sites</h1><a href="/fr/sites/1">Site one</a>
    <button onclick="fetch('/api/broken')">Load</button>
    <button onclick="fetch('/api/write', { method: 'POST' }).catch(() => {})">Write</button>`,
  "/fr/sites/1": "<h1>Site one detail</h1>",
  "/fr/settings":
    "<h1>Settings</h1><script>setTimeout(() => { throw new Error('boom') }, 0)</script>",
};

let cleanup: Array<() => Promise<unknown> | void> = [];
afterEach(async () => {
  for (const fn of cleanup.reverse()) await fn();
  cleanup = [];
});

describe("captureScenarios (real browser)", () => {
  it("follows pages with navigate, reloads the start page, and notes errors per step", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    cleanup.push(() => browser.close());
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-scenarios-"));
    cleanup.push(() => rmSync(outDir, { recursive: true, force: true }));
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.route(`${BASE}/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/api/broken") return route.fulfill({ status: 500, body: "{}" });
      const html = PAGES[pathname];
      return route.fulfill({
        status: html ? 200 : 404,
        contentType: "text/html",
        body: html ?? "missing",
      });
    });
    const startUrl = `${BASE}/fr/sites`;
    const reload = async () => {
      await page.goto(startUrl);
    };
    await reload();
    const scenarios: Scenario[] = [
      {
        name: "detail",
        title: "Detail",
        navigate: true,
        steps: [
          { action: "click", target: { role: "button", name: "Load" } },
          { action: "click", target: { role: "button", name: "Write" } },
          { action: "click", target: { role: "link", name: "Site one" } },
          { action: "expectUrl", path: "/sites/1" },
          { action: "expectText", text: "Site one detail" },
          { action: "goto", path: "/settings" },
          { action: "capture", name: "settings" },
        ],
      },
      {
        name: "stay",
        title: "Stay",
        steps: [
          { action: "expectText", text: "Sites", target: { role: "heading" } },
          { action: "click", target: { role: "link", name: "Site one" } },
          { action: "capture", name: "never" },
        ],
      },
    ];
    const config = {
      baseUrl: BASE,
      locales: ["en", "fr"],
      localePrefix: "as-needed",
      scenarios: { "/sites": scenarios },
      allowWrites: [],
    } as unknown as ResolvedConfig;
    const job: Job = {
      route: "/sites",
      routeKey: "sites",
      locale: "fr",
      viewport: "desktop",
      guest: false,
      url: startUrl,
    };
    const progress: string[] = [];
    const note = await captureScenarios(page, job, outDir, {
      config,
      reload,
      progress: (message) => progress.push(message),
    });
    const [detail, stay] = writeScenariosJson(outDir).scenarios;
    expect(note).toMatchObject({ scenarios: 2, ok: 1, captures: 1, blocked: 1 });

    expect(detail!.status).toBe("ok");
    expect(detail!.blocked).toEqual(["POST /api/write"]);
    const steps = detail!.steps;
    expect(steps[0]!.errors?.some((e) => e.includes("/api/broken: HTTP 500"))).toBe(true);
    // Requête bloquée par la garde : pas une erreur.
    expect(steps[1]!.errors).toBeUndefined();
    expect(steps[2]!.url).toBe("/fr/sites/1");
    expect(steps[3]!.url).toBeUndefined();
    expect(steps[5]!.url).toBe("/fr/settings");
    expect(steps[5]!.errors).toContain("boom");

    // Sans navigate : repart de la page de départ, échoue au changement de page.
    expect(stay!.steps.map((s) => s.status)).toEqual(["ok", "failed", "skipped"]);
    expect(stay!.steps[1]!.reason).toBe("navigated to /fr/sites/1");

    // Log en direct : une ligne par étape jouée, avec son résultat (sautées : rien).
    expect(progress[0]).toBe('scenario "detail" 1/7 ✓ click button "Load"');
    expect(progress).toContain(
      'scenario "stay" 2/3 ✗ click link "Site one" (navigated to /fr/sites/1)',
    );
    expect(progress.filter((m) => m.startsWith('scenario "detail"'))).toHaveLength(7);
    expect(progress.filter((m) => m.startsWith('scenario "stay"'))).toHaveLength(2);
  }, 30_000);
});
