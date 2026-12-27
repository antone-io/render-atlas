import { describe, expect, it } from "vitest";

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";

import { DEFAULT_SCREENSHOT } from "../../../../src/config/screenshot.js";
import type { Job } from "../../../../src/capture/jobs.js";
import { mockLayer } from "../../../../src/capture/mocks/install.js";
import { capturePage, firstLines, isWatched } from "../../../../src/capture/page.js";

describe("isWatched", () => {
  it("watches fetch and XHR by default", () => {
    expect(isWatched("http://app.localhost/api", "fetch", [])).toBe(true);
    expect(isWatched("http://app.localhost/api", "xhr", [])).toBe(true);
    expect(isWatched("http://app.localhost/logo.png", "image", [])).toBe(false);
  });

  it("watches only the URLs that contain a given part", () => {
    expect(isWatched("http://api.localhost/graphql", "fetch", ["/graphql"])).toBe(true);
    expect(isWatched("http://app.localhost/api/me", "fetch", ["/graphql"])).toBe(false);
    expect(isWatched("http://api.localhost/graphql", "other", ["/graphql"])).toBe(true);
  });
});

describe("firstLines", () => {
  it("keeps the first two lines that are not empty", () => {
    expect(firstLines("\n  Error: boom  \n\n  at Page (page.tsx:1)\n  at next")).toBe("Error: boom at Page (page.tsx:1)");
  });

  it("removes the console format markers", () => {
    expect(firstLines("Warning: %s failed %o")).toBe("Warning:  failed");
  });

  it("accepts a value that is not a string", () => {
    expect(firstLines(undefined)).toBe("undefined");
    expect(firstLines("")).toBe("");
  });
});

describe("capturePage (real browser)", () => {
  it("reports each step of the page to progress", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-page-"));
    try {
      const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
      await context.route("http://app.localhost/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<h1>About</h1><p>Enough text for a page that is not empty.</p>",
        }),
      );
      const job: Job = {
        route: "/about",
        routeKey: "about",
        locale: "default",
        viewport: "desktop",
        guest: false,
        url: "http://app.localhost/about",
      };
      const progress: string[] = [];
      const result = await capturePage(context, job, outDir, {
        loadingSelector: "",
        requests: [],
        ignoreLoaders: false,
        scale: 1,
        progress: (message) => progress.push(message),
      });
      expect(result.ok).toBe(true);
      expect(result.file).toBe("default/desktop/about.png");
      // Persona : fichier sous son dossier, champ dans le résultat.
      const agence = await capturePage(context, { ...job, persona: "agence" }, outDir, {
        loadingSelector: "",
        requests: [],
        ignoreLoaders: false,
        scale: 1,
      });
      expect(agence).toMatchObject({ persona: "agence", file: "agence/default/desktop/about.png" });
      expect(progress).toEqual([
        "opening…",
        "loaded (HTTP 200), waiting for a quiet page…",
        "full page captured",
      ]);
    } finally {
      await browser.close();
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);

  it("applies the screenshot settings of the config", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-shot-"));
    try {
      const context = await browser.newContext({ viewport: { width: 400, height: 300 } });
      // Page de 1200 px : note le thème, le défilement et la présence du bandeau.
      await context.route("http://app.localhost/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<body style="margin:0"><main style="height:1200px">Enough text for a real page.<section style="content-visibility:auto">Below</section></main>
            <div class="chat" style="height:500px">Chat</div>
            <script>
              console.error("known: socket closed");
              addEventListener("scroll", () => { if (scrollY > 800) document.body.dataset.end = "1"; });
              setTimeout(() => {
                const el = document.createElement("p");
                el.id = "late"; el.textContent = "Late"; el.style.margin = "0";
                document.querySelector("main").append(el);
              }, 900);
            </script></body>`,
        }),
      );
      const job: Job = {
        route: "/about",
        routeKey: "about",
        locale: "default",
        viewport: "desktop",
        guest: false,
        url: "http://app.localhost/about",
      };
      const base = { loadingSelector: "", requests: [], ignoreLoaders: true, scale: 1, ignoreErrors: ["socket closed"] };
      let seen: unknown = null;
      const full = await capturePage(context, job, outDir, {
        ...base,
        screenshot: {
          ...DEFAULT_SCREENSHOT,
          colorScheme: "dark",
          scroll: true,
          waitFor: "#late",
          hide: [".chat"],
        },
        afterCapture: async (page) => {
          seen = await page.evaluate(() => ({
            dark: matchMedia("(prefers-color-scheme: dark)").matches,
            late: Boolean(document.querySelector("#late")),
            end: document.body.dataset.end,
            top: scrollY,
            section: getComputedStyle(document.querySelector("section")!).contentVisibility,
          }));
          return {};
        },
      });
      expect(full).toMatchObject({ ok: true, warnings: [], width: 400, height: 1200 });
      expect(seen).toEqual({ dark: true, late: true, end: "1", top: 0, section: "visible" });

      const visible = await capturePage(context, { ...job, routeKey: "visible" }, outDir, {
        ...base,
        screenshot: { ...DEFAULT_SCREENSHOT, fullPage: false, waitFor: "#never", timeoutMs: 700 },
      });
      expect(visible).toMatchObject({
        ok: true,
        height: 300,
        warnings: ["waitFor not visible: #never"],
      });

      const strict = await capturePage(context, { ...job, routeKey: "strict" }, outDir, {
        ...base,
        ignoreErrors: ["another error"],
      });
      expect(strict.warnings).toEqual(["JS error: known: socket closed"]);
    } finally {
      await browser.close();
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);

  it("opens the page with the mocks of the route and warns about the unused ones", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-mock-page-"));
    try {
      const context = await browser.newContext({ viewport: { width: 400, height: 300 } });
      await context.route("http://app.localhost/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<p id="name">Enough text for a page that is not empty.</p>
            <script>fetch("/api/invite").then((r) => r.json()).then((d) => { document.querySelector("#name").textContent = "Invited to the workspace " + d.team; })</script>`,
        }),
      );
      const job: Job = {
        route: "/invite/[token]",
        routeKey: "invite/_token_",
        locale: "default",
        viewport: "desktop",
        guest: false,
        url: "http://app.localhost/invite/demo",
      };
      let text = "";
      const result = await capturePage(context, job, outDir, {
        loadingSelector: "",
        requests: [],
        ignoreLoaders: true,
        scale: 1,
        mocks: {
          layer: mockLayer({ "GET /api/invite": { team: "Acme" }, GetTypo: { data: {} } }),
          data: {},
        },
        afterCapture: async (page) => {
          text = (await page.textContent("#name")) ?? "";
          return {};
        },
      });
      expect(text).toBe("Invited to the workspace Acme");
      expect(result).toMatchObject({
        ok: true,
        mocks: ["GET /api/invite"],
        warnings: ["mock never called: GetTypo"],
      });
    } finally {
      await browser.close();
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);

  it("waits for a main area still empty under the header, then says it is loading", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const outDir = mkdtempSync(path.join(tmpdir(), "atlas-empty-main-"));
    try {
      const context = await browser.newContext({ viewport: { width: 400, height: 300 } });
      // Coque de l'app : l'en-tête est dans le premier `<main>`, la page dans le second.
      const shell = (script: string) =>
        `<main><div>Header of the app, with enough text</div><main id="page" aria-busy="true"></main></main>
         <script>${script}</script>`;
      const pages: Record<string, string> = {
        "/slow": shell(
          `setTimeout(() => { document.querySelector("#page").textContent = "Content"; }, 2500)`,
        ),
        "/image": shell(
          `document.querySelector("#page").innerHTML = "<svg width='40' height='40'></svg>"`,
        ),
        "/empty": shell(""),
      };
      await context.route("http://app.localhost/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: pages[new URL(route.request().url()).pathname],
        }),
      );
      let text = "";
      const take = (name: string, ignoreLoaders = false) =>
        capturePage(
          context,
          {
            route: `/${name}`,
            routeKey: name,
            locale: "default",
            viewport: "desktop",
            guest: false,
            url: `http://app.localhost/${name}`,
          },
          outDir,
          {
            loadingSelector: "",
            requests: [],
            ignoreLoaders,
            scale: 1,
            screenshot: { ...DEFAULT_SCREENSHOT, timeoutMs: 4000 },
            afterCapture: async (page) => {
              text = (await page.textContent("#page")) ?? "";
              return {};
            },
          },
        );
      const slow = await take("slow");
      expect(slow).toMatchObject({ ok: true, loading: false, warnings: [] });
      expect(text).toBe("Content");
      expect(await take("image")).toMatchObject({ ok: true, warnings: [] });
      expect(await take("empty")).toMatchObject({
        ok: false,
        loading: true,
        warnings: ["main content still empty"],
      });
      // `demoLoaders` : pas de contrôle.
      expect(await take("empty", true)).toMatchObject({ ok: true, loading: false });
      // Même fichier, autre date : la galerie ouverte recharge l'image.
      const again = await take("slow");
      expect(again.file).toBe(slow.file);
      expect(Date.parse(again.capturedAt!)).toBeGreaterThan(Date.parse(slow.capturedAt!));
    } finally {
      await browser.close();
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);
});
