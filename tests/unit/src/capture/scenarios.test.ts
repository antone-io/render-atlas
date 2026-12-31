import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";
import { afterEach, describe, expect, it } from "vitest";

import type { ResolvedConfig } from "../../../../src/config/load-config.js";
import {
  captureScenarios,
  peekScenarios,
  writeScenariosJson,
} from "../../../../src/capture/scenarios.js";
import type { Job } from "../../../../src/capture/jobs.js";
import { mockLayer } from "../../../../src/capture/mocks/install.js";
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

  it("sets the mocks before the reload, removes them after, and warns about the unused ones", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    cleanup.push(() => browser.close());
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-mocks-"));
    cleanup.push(() => rmSync(outDir, { recursive: true, force: true }));
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    // La page affiche ses invitations dès son chargement, et accepte par une mutation.
    await page.route(`${BASE}/**`, (route) =>
      new URL(route.request().url()).pathname === "/graphql"
        ? route.fulfill({ contentType: "application/json", body: '{"data":{"invites":["none"]}}' })
        : route.fulfill({
            contentType: "text/html",
            body: `<h1>Home</h1><p id="list"></p><button onclick="send('mutation', 'Accept')">Join</button>
              <script>
                const send = (kind, operationName) =>
                  fetch("/graphql", { method: "POST", body: JSON.stringify({ operationName, query: kind + " " + operationName + " { a }" }) })
                    .then((res) => res.json())
                    .then(({ data }) => { list.textContent = data.invites.join(); }, () => { list.textContent = "blocked"; });
                send("query", "Invites");
              </script>`,
          }),
    );
    const reload = async () => {
      await page.goto(`${BASE}/`);
      await page.waitForLoadState("networkidle");
    };
    await reload();
    const text = (value: string) => ({ action: "expectText", text: value }) as const;
    const capture = { action: "capture", name: "end" } as const;
    const scenarios: Scenario[] = [
      {
        name: "invited",
        title: "Invited",
        mocks: {
          Invites: { data: { invites: ["Acme"] } },
          Accept: { data: { invites: ["joined"] } },
          Typo: { data: {} },
        },
        steps: [
          text("Acme"),
          { action: "click", target: { role: "button", name: "Join" } },
          text("joined"),
          capture,
        ],
      },
      {
        name: "plain",
        title: "Plain",
        steps: [
          text("from route"),
          { action: "click", target: { role: "button", name: "Join" } },
          text("blocked"),
          capture,
        ],
      },
      { name: "bad", title: "Bad", mocks: { Invites: { invites: [] } }, steps: [capture] },
    ];
    const config = {
      baseUrl: BASE,
      locales: ["en"],
      localePrefix: "never",
      scenarios: { "/": scenarios },
      allowWrites: [],
    } as unknown as ResolvedConfig;
    const job: Job = {
      route: "/",
      routeKey: "index",
      locale: "en",
      viewport: "desktop",
      guest: false,
      url: `${BASE}/`,
    };
    const progress: string[] = [];
    const layer = mockLayer({ Invites: { data: { invites: ["from route"] } } });
    await captureScenarios(page, job, outDir, {
      config,
      reload,
      mocks: { layer, data: {} },
      progress: (message) => progress.push(message),
    });
    const [invited, plain, bad] = writeScenariosJson(outDir).scenarios;
    expect(invited).toMatchObject({
      status: "ok",
      mocks: ["Invites", "Accept"],
      warnings: ["mock never called: Typo"],
      blocked: [],
    });
    expect(progress).toContain('scenario "invited" ⚠ mock never called: Typo');
    // Sans mock propre : celui de la route répond, et la garde bloque de nouveau la mutation.
    expect(plain).toMatchObject({ status: "ok", mocks: ["Invites"], blocked: ["mutation Accept"] });
    expect(plain!.warnings).toBeUndefined();
    expect([...layer.called]).toEqual(["Invites"]);
    expect(bad!.error).toContain('invalid scenario: mock "Invites": a GraphQL response needs');
    expect(bad!.steps).toEqual([]);
  }, 30_000);

  it("gives each step as soon as it is captured, and keeps the last images on a retry", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    cleanup.push(() => browser.close());
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-live-"));
    cleanup.push(() => rmSync(outDir, { recursive: true, force: true }));
    const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
    const url = `${BASE}/`;
    await page.route(`${BASE}/**`, (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Home</h1>" }),
    );
    const config = {
      baseUrl: BASE,
      locales: ["en"],
      localePrefix: "never",
      scenarios: {
        "/": [
          {
            name: "two",
            title: "Two",
            steps: [
              { action: "capture", name: "a" },
              { action: "capture", name: "b" },
            ],
          },
        ],
      },
      allowWrites: [],
    } as unknown as ResolvedConfig;
    const job: Job = {
      route: "/",
      routeKey: "index",
      locale: "en",
      viewport: "desktop",
      guest: false,
      url,
    };
    /** Après chaque étape : images montrées, et scénario en cours ou non. */
    const play = async () => {
      const seen: Array<[number, boolean, string[]]> = [];
      await captureScenarios(page, job, outDir, {
        config,
        reload: async () => {
          await page.goto(url);
        },
        progress: () => {
          const [s] = peekScenarios(outDir).scenarios;
          const shots = s!.steps.filter((step) => step.file);
          seen.push([shots.length, Boolean(s!.running), shots.map((step) => step.capturedAt!)]);
        },
      });
      return seen;
    };
    const first = await play();
    expect(first.map(([n, running]) => [n, running])).toEqual([
      [1, true],
      [2, true],
    ]);
    const second = await play();
    expect(second.map(([n]) => n)).toEqual([2, 2]);
    // Première étape reprise, la seconde montre encore son image d'avant.
    expect(second[0]![2][0]).not.toBe(first[1]![2][0]);
    expect(second[0]![2][1]).toBe(first[1]![2][1]);
    const [done] = writeScenariosJson(outDir).scenarios;
    expect(done).toMatchObject({ status: "ok" });
    expect(done).not.toHaveProperty("running");
    const dir = path.join(outDir, "scenarios/en/desktop/index");
    expect(readdirSync(dir).sort()).toEqual(["two-a.png", "two-b.png"]);
  }, 30_000);
});
