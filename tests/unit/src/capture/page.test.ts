import { describe, expect, it } from "vitest";

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";

import type { Job } from "../../../../src/capture/jobs.js";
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
});
