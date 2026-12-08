import { chromium } from "playwright";
import { describe, expect, it } from "vitest";

import { adoptInside, hoverPoint, scanAppeared, waitQuiet, type AppearArgs } from "../../../../../src/capture/states/appear.js";

const args = (mode: AppearArgs["mode"]): AppearArgs => ({
  mode,
  attr: "data-atlas-state",
  prefix: "t-a",
  trigger: "#trigger",
  ignore: [".devtools"],
  componentAttribute: "data-component",
});

describe("scanAppeared (real browser)", () => {
  it("finds new content outside the trigger, through transparent wrappers, and notes the way back", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    try {
      const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
      await page.setContent(`<button id="trigger">Pin <span class="dot" hidden>•</span></button>
        <div class="layer" style="position:absolute;left:100px;top:300px;opacity:0"></div>`);
      expect(await page.evaluate(scanAppeared, args("scan"))).toEqual({ roots: [], changed: false, removed: 0 });
      await page.evaluate(scanAppeared, args("snapshot"));
      await page.evaluate(() => {
        document.querySelector<HTMLElement>(".dot")!.hidden = false;
        const layer = document.querySelector<HTMLElement>(".layer")!;
        // Bulle décalée vers le haut par transform : hors de la boîte de son enveloppe.
        layer.innerHTML =
          '<div data-component="CommentBubble" class="bubble -translate-y-full z-10" style="transform:translateY(-100%);width:200px;height:80px;background:#fff;border:1px solid #888"><button>Reply</button></div>';
        layer.style.opacity = "1";
        document.body.insertAdjacentHTML("beforeend", '<div role="status" style="width:100px;height:30px">Saved</div><div class="devtools" style="width:50px;height:50px">dev</div>');
      });
      const found = await page.evaluate(scanAppeared, args("scan"));
      expect(found.changed).toBe(true);
      expect(found.roots).toHaveLength(1);
      expect(found.roots[0]).toMatchObject({
        id: "t-a0",
        component: "CommentBubble",
        key: "appeared|CommentBubble|bubble|",
        label: "CommentBubble appeared",
        text: "Reply",
      });
      expect(found.roots[0]!.rect).toMatchObject({ x: 100, y: 218, width: 202, height: 82 });
      expect(await page.locator("[data-atlas-state=t-a0]").getAttribute("class")).toContain("bubble");
      // Bouton de la bulle adopté, jamais la bulle elle-même.
      await page.evaluate(() => {
        document.querySelector(".bubble")!.setAttribute("data-item", "0");
        document.querySelector(".bubble button")!.setAttribute("data-item", "1");
      });
      expect(await page.evaluate(adoptInside, ["data-item", "data-atlas-state", "[data-atlas-state=t-a0]", "x-"] as const)).toEqual(["1"]);
      // Retour à l'état du relevé : plus rien de changé.
      await page.evaluate(() => {
        document.querySelector(".layer")!.innerHTML = "";
        document.querySelectorAll("[role=status], .devtools").forEach((e) => e.remove());
      });
      expect(await page.evaluate(scanAppeared, args("scan"))).toMatchObject({ roots: [], changed: false });
      // Page redessinée (beaucoup de racines) : pas une bulle, mais un changement.
      await page.evaluate(() => {
        for (let i = 0; i < 6; i++) document.body.insertAdjacentHTML("beforeend", '<p style="height:20px">row</p>');
      });
      expect(await page.evaluate(scanAppeared, args("scan"))).toMatchObject({ roots: [], changed: true });
      // Vue remplacée (contenu disparu) : pas une bulle non plus.
      await page.evaluate(() => {
        document.querySelectorAll("p").forEach((p) => p.remove());
        document.body.insertAdjacentHTML("beforeend", '<div class="files" style="height:40px"><p>a</p><p>b</p><p>c</p><p>d</p></div>');
        document.querySelector("#trigger")!.insertAdjacentHTML("afterend", "<span></span>");
      });
      await page.evaluate(scanAppeared, args("snapshot"));
      await page.evaluate(() => {
        document.querySelector(".files")!.remove();
        document.body.insertAdjacentHTML("beforeend", '<div class="prod" style="height:40px">Prod</div>');
      });
      expect(await page.evaluate(scanAppeared, args("scan"))).toMatchObject({ roots: [], changed: true, removed: 5 });
    } finally {
      await browser.close();
    }
  });

  it("hoverPoint avoids a control nested in the trigger", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    try {
      const page = await browser.newPage();
      await page.setContent(`<div id="card" role="button" style="position:absolute;left:0;top:0;width:200px;height:40px">
        <button style="position:absolute;left:90px;top:10px;width:20px;height:20px">i</button></div>`);
      const point = await page.evaluate(hoverPoint, "#card");
      expect(point).not.toBeNull();
      expect(point!.x < 90 || point!.x > 110 || point!.y < 10 || point!.y > 30).toBe(true);
      expect(await page.evaluate(hoverPoint, "#none")).toBeNull();
    } finally {
      await browser.close();
    }
  });

  it("waitQuiet returns once the DOM stops moving, or at the limit", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    try {
      const page = await browser.newPage();
      const t0 = Date.now();
      await page.evaluate(waitQuiet, [100, 2000] as const);
      expect(Date.now() - t0).toBeLessThan(1000);
      // DOM qui bouge sans cesse : rend à la limite.
      await page.evaluate(() => setInterval(() => document.body.setAttribute("data-t", String(Math.random())), 20));
      const t1 = Date.now();
      await page.evaluate(waitQuiet, [100, 400] as const);
      expect(Date.now() - t1).toBeGreaterThanOrEqual(380);
    } finally {
      await browser.close();
    }
  });
});
