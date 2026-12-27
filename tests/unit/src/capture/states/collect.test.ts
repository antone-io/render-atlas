import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { collectElements, type Collected } from "../../../../../src/capture/states/collect.js";

const ARGS = {
  attr: "data-test-id",
  dangerSource: "delete",
  ignore: [],
  componentAttribute: "data-component",
};

let browser: Browser | null = null;
beforeAll(async () => {
  browser = await chromium.launch().catch(() => null);
});
afterAll(async () => {
  await browser?.close();
});

/** Page neuve de 800 × 600 (test sauté sans Chromium). */
async function newPage(skip: () => void): Promise<Page> {
  if (!browser) {
    skip();
    throw new Error("no Chromium");
  }
  return browser.newPage({ viewport: { width: 800, height: 600 } });
}

const byText = (found: Collected[]) => Object.fromEntries(found.map((e) => [e.text, e]));

describe("collectElements (real browser)", () => {
  it("finds controls shown only on hover or focus of a parent", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <style>
        .act { display: none } .row:hover .act { display: inline-flex }
        .fade { opacity: 0 }
        .gh { &:is(:where(.group):hover *) { @media (hover: hover) { opacity: 1 } } }
        .lock { visibility: hidden } .box:focus-within .lock { visibility: visible }
        .closed { display: none }
      </style>
      <div class="row"><span>Row</span><button class="act">Edit</button></div>
      <div class="group"><span>Card</span><button class="fade gh">Copy</button></div>
      <div class="box"><input placeholder="Name"><button class="lock">Clear</button></div>
      <div class="closed"><button class="inner">Reply</button></div>`);
    const found = await page.evaluate(collectElements, ARGS);
    const t = byText(found);
    expect(t.Edit).toMatchObject({ reveal: "hover", label: "button on hover" });
    expect(t.Copy).toMatchObject({ reveal: "hover" });
    expect(t.Clear).toMatchObject({ reveal: "focus" });
    expect(t.Reply).toBeUndefined();
    expect(t.Name!.reveal).toBeUndefined();
    // Ancêtre à survoler : marqué, et c'est bien la ligne.
    expect(await page.locator(t.Edit!.revealHost!).getAttribute("class")).toBe("row");
  });

  it("flags elements to scroll to and prefers a visible example of the type", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <div style="height:100px;overflow:auto">
        <div style="height:400px"></div><button class="b">Far</button>
      </div>
      <button class="b">Near</button>
      <div style="height:2000px"></div><a href="#x">Bottom</a>`);
    const found = await page.evaluate(collectElements, ARGS);
    const t = byText(found);
    expect(t.Near).toMatchObject({ occurrences: 2 });
    expect(t.Near!.scroll).toBeUndefined();
    // Même type, autre texte : variante (déclencheur à ouvrir), pas un nouvel exemplaire.
    expect(t.Far).toMatchObject({ variant: true });
    expect(t.Bottom).toMatchObject({ scroll: true });
  });

  it("reads open shadow DOM, ARIA widgets and pointer-only elements", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <div id="host"></div>
      <div role="combobox" tabindex="-1">Pick</div>
      <div role="option">One</div>
      <div class="pin" style="cursor:pointer;width:20px;height:20px">Pin</div>
      <button style="cursor:pointer"><span style="cursor:pointer">Inside</span></button>
      <script>
        const root = document.getElementById("host").attachShadow({ mode: "open" });
        root.innerHTML = '<button class="sh">Shadow</button>';
      </script>`);
    const found = await page.evaluate(collectElements, ARGS);
    const t = byText(found);
    expect(t.Shadow).toMatchObject({ shadow: true });
    expect(await page.locator('[data-test-id="' + t.Shadow!.id + '"]').count()).toBe(1);
    expect(t.Pick).toMatchObject({ label: "div [combobox]" });
    expect(t.One).toMatchObject({ label: "div [option]" });
    expect(t.Pin).toMatchObject({ clickable: true, openable: false, label: "div clickable" });
    expect(found.filter((e) => e.clickable)).toHaveLength(1);
  });

  it("keeps same-look triggers with a new text as variants, once per text", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <button class="add">Add breakpoint</button>
      <button class="add">New link</button>
      <button class="add">new link</button>
      <button class="add">Delete site</button>
      <button class="add" type="submit" form="f">Save</button><form id="f"></form>
      <a class="go" href="/a">Users</a><a class="go" href="/b">Teams</a>
      <button class="menu" aria-haspopup="menu">Sites</button>
      <button class="menu" aria-haspopup="menu">Links</button>`);
    const found = await page.evaluate(collectElements, ARGS);
    const t = byText(found);
    expect(t["Add breakpoint"]!.variant).toBeUndefined();
    expect(t["New link"]).toMatchObject({
      variant: true,
      probeClick: true,
      key: t["Add breakpoint"]!.key,
    });
    // Même texte (casse ignorée), libellé destructif, submit, lien vers une page : pas de variante.
    expect(found.filter((e) => e.text.toLowerCase() === "new link")).toHaveLength(1);
    expect(t["Delete site"]).toBeUndefined();
    expect(t.Save).toBeUndefined();
    expect(t.Teams).toBeUndefined();
    expect(t.Links).toMatchObject({ variant: true, openable: true });
    expect(await page.locator(`[data-test-id="${t.Links!.id}"]`).textContent()).toBe("Links");
  });

  it("names elements without text from ARIA, title, image or icon", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <span id="lb">Close panel</span>
      <button class="a" aria-labelledby="lb"></button>
      <button class="b" title="Settings"></button>
      <button class="c"><img alt="Avatar" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></button>
      <button class="d"><svg class="lucide lucide-ellipsis" width="16" height="16"></svg></button>
      <button class="e"><span data-icon="trash-2" style="display:inline-block;width:16px;height:16px"></span></button>
      <div role="menuitemradio" class="row">Last 7 days <span role="radio" aria-checked="false" tabindex="0" style="display:inline-block;width:16px;height:16px;border:1px solid"></span></div>
      <span role="checkbox" aria-checked="false" tabindex="0" style="display:inline-block;width:16px;height:16px"><svg class="lucide lucide-minus" width="16" height="16"></svg></span>`);
    const all = await page.evaluate(collectElements, ARGS);
    // Le dessin d'une case (tiret, coche) n'est pas son nom.
    expect(all.find((e) => e.label.includes("[checkbox]"))!.text).toBe("");
    const found = all.filter((e) => !e.label.includes("[checkbox]"));
    const texts = found.map((e) => e.text);
    expect(texts).toEqual(
      expect.arrayContaining(["Close panel", "Settings", "Avatar", "ellipsis", "trash-2"]),
    );
    expect(found.find((e) => e.label.includes("[radio]"))!.text).toBe("Last 7 days");
    expect(texts.every(Boolean)).toBe(true);
  });

  it("measures a visually hidden checkbox or radio on its label", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <style>.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}</style>
      <label class="box" style="display:inline-block;padding:4px"><input type="checkbox" class="sr"> Notify</label>
      <input type="radio" id="r" style="opacity:0;position:absolute"><label for="r" class="opt" style="display:inline-block;padding:4px">Daily</label>
      <input type="checkbox" checked> Plain`);
    const found = await page.evaluate(collectElements, ARGS);
    const t = byText(found);
    expect(t.Notify!.proxy).toBeTruthy();
    expect(await page.locator(t.Notify!.proxy!).getAttribute("class")).toBe("box");
    expect(await page.locator(t.Daily!.proxy!).getAttribute("class")).toBe("opt");
    // Case visible : mesurée sur elle-même (sans nom : texte vide, pas « on »).
    const plain = found.find((e) => e.label === "input (checkbox)" && !e.proxy);
    expect(plain).toBeTruthy();
    expect(plain!.text).not.toBe("on");
  });

  it("flags what a click can check, and prefers one not checked yet when asked", async (ctx) => {
    const page = await newPage(() => ctx.skip());
    await page.setContent(`
      <label><input type="checkbox" checked>News</label>
      <label><input type="checkbox">Offers</label>
      <button role="switch" aria-checked="false">Dark</button>
      <button role="switch" aria-checked="false" style="color:red">Delete all</button>
      <button role="switch" aria-checked="false" style="color:blue" disabled>Off</button>
      <button aria-pressed="false">Bold</button>`);
    const checkable = async (preferUnchecked: boolean) =>
      (await page.evaluate(collectElements, { ...ARGS, preferUnchecked }))
        .filter((e) => e.checkable)
        .map((e) => e.text);
    expect(await checkable(false)).toEqual(["News", "Dark"]);
    expect(await checkable(true)).toEqual(["Offers", "Dark"]);
  });
});
