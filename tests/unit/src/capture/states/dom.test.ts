import { chromium } from "playwright";
import { describe, expect, it } from "vitest";

import {
  ATTR,
  adoptPanelItems,
  frameBox,
  frameScopes,
  intersect,
  markPanels,
  nodeIdOf,
  rectOf,
  toPage,
  wholePixels,
} from "../../../../../src/capture/states/dom.js";

describe("rectangles", () => {
  it("intersect: common part, or null when it is empty", () => {
    expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toEqual({ x: 5, y: 5, width: 5, height: 5 });
    expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 0, width: 5, height: 5 })).toBeNull();
  });

  it("toPage: frame origin plus scaled position and size", () => {
    const box = { x: 100, y: 50, scale: 0.5, visible: { x: 100, y: 50, width: 200, height: 200 } };
    expect(toPage({ x: 10, y: 20, width: 40, height: 10, covered: false }, box)).toEqual({ x: 105, y: 60, width: 20, height: 5, covered: false });
  });

  it("wholePixels: covers the rectangle on whole pixels", () => {
    expect(wholePixels({ x: 1.5, y: 2.2, width: 3, height: 3 })).toEqual({ x: 1, y: 2, width: 4, height: 4 });
  });
});

describe("frames (real browser)", () => {
  it("places iframes in the page, finds CDP nodes in same-origin, cross-origin and shadow DOM", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    try {
      const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
      const page = await context.newPage();
      // Deux sites distincts : l'iframe de b.test tourne dans un autre processus (session CDP à part).
      await page.route("http://*.test/**", (route) => {
        const url = new URL(route.request().url());
        const body =
          url.hostname === "b.test"
            ? `<body style="margin:0"><style>button:hover{color:rgb(255, 0, 0)}</style><button ${ATTR}="x" style="margin:10px">Cross</button></body>`
            : url.pathname === "/inner"
              ? `<body style="margin:0"><style>button:hover{color:rgb(255, 0, 0)}</style><button ${ATTR}="y" style="margin:20px">Same</button><div id="h"></div>
                 <script>document.getElementById("h").attachShadow({mode:"open"}).innerHTML='<style>button:hover{color:red}</style><button ${ATTR}="z">Shadow</button>'</script></body>`
              : `<body style="margin:0"><style>button:hover{color:rgb(255, 0, 0)}</style><iframe src="/inner" style="position:absolute;left:40px;top:30px;width:200px;height:100px;border:5px solid red"></iframe>
                 <iframe src="http://b.test/" style="position:absolute;left:300px;top:0;width:400px;height:200px;border:0;transform:scale(0.5);transform-origin:0 0"></iframe></body>`;
        return route.fulfill({ contentType: "text/html", body });
      });
      await page.goto("http://a.test/");
      await page.waitForLoadState("load");
      const same = page.frames().find((f) => f.url().endsWith("/inner"))!;
      const cross = page.frames().find((f) => f.url().startsWith("http://b.test"))!;
      expect(await frameBox(same, { width: 800, height: 600 })).toMatchObject({ x: 45, y: 35, scale: 1 });
      expect(await frameBox(cross, { width: 800, height: 600 })).toMatchObject({ x: 300, y: 0, scale: 0.5 });

      const cdp = await context.newCDPSession(page);
      const scopes = frameScopes(page, context, cdp);
      await scopes.enableMain();
      try {
        for (const [frame, id] of [[same, "y"], [same, "z"], [cross, "x"]] as const) {
          const scope = await scopes.scopeOf(frame);
          const nodeId = await nodeIdOf(scope, id);
          expect(nodeId).toBeGreaterThan(0);
          // Le nœud trouvé est le bon : survol forcé, visible dans le frame.
          await scope.cdp.send("CSS.forcePseudoState", { nodeId: nodeId!, forcedPseudoClasses: ["hover"] });
          expect(await frame.locator(`[${ATTR}="${id}"]`).evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 0, 0)");
        }
        expect(await rectOf(same, "z")).toMatchObject({ hidden: false, covered: false });
        expect(await nodeIdOf(await scopes.scopeOf(same), "absent")).toBeNull();
      } finally {
        await scopes.detach();
      }
    } finally {
      await browser.close();
    }
  });

  it("adoptPanelItems keeps the items of a new panel only, never the panel itself", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    try {
      const page = await browser.newPage();
      await page.setContent(`<div role="menu" id="old"><button data-i="0">Old</button></div><button data-i="1" id="t">Trigger</button>`);
      await markPanels(page);
      await page.evaluate(() =>
        document.body.insertAdjacentHTML(
          "beforeend",
          '<div role="menu" tabindex="0" data-i="2"><button role="menuitem" data-i="3">Edit</button><button role="menuitem" data-i="4">Copy</button></div>',
        ),
      );
      expect(await adoptPanelItems(page, "data-i", "m-", "#t")).toEqual(["3", "4"]);
      expect(await page.locator(`[${ATTR}]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-atlas-state")))).toEqual(["m-3", "m-4"]);
      expect(await page.locator("[data-i]").count()).toBe(0);
    } finally {
      await browser.close();
    }
  });
});
