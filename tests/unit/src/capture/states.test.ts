import { readFileSync } from "node:fs";
import path from "node:path";

import { chromium } from "playwright";
import { afterEach, describe, expect, it } from "vitest";

import type { VariantKey } from "../../../../src/report/states-types.js";
import type { Job } from "../../../../src/capture/jobs.js";
import {
  captureStates,
  frameLabel,
  hasToggles,
  writeStatesJson,
} from "../../../../src/capture/states.js";
import { collectElements, type Collected } from "../../../../src/capture/states/collect.js";
import {
  clipAround,
  fileKey,
  isSameRender,
  recordPage,
  registerElement,
  seedStates,
  storeFor,
  takeStates,
} from "../../../../src/capture/states/store.js";
import { makeTempDir } from "../../helpers.js";

const job = (routeKey: string, viewport = "desktop"): Job => ({
  route: `/${routeKey}`,
  routeKey,
  locale: "en",
  viewport,
  guest: false,
  url: `http://app.localhost/${routeKey}`,
});

const element = (key: string, label = "Button"): Collected => ({
  id: "0",
  key,
  label,
  component: "Button",
  text: "Save",
  isField: false,
  disabled: false,
  openable: false,
  popup: false,
  tooltip: false,
  occurrences: 2,
});

describe("clipAround", () => {
  const viewport = { width: 800, height: 600 };

  it("covers every rectangle plus the margin, on whole pixels", () => {
    const clip = clipAround(
      [
        { x: 100.5, y: 100, width: 400, height: 150 },
        { x: 300, y: 300, width: 20, height: 20.2 },
      ],
      8,
      viewport,
    );
    expect(clip).toEqual({ x: 92, y: 92, width: 417, height: 237 });
  });

  it("widens a small element to the minimum size, centered on it", () => {
    expect(clipAround([{ x: 400, y: 300, width: 20, height: 20 }], 8, viewport)).toEqual({
      x: 230,
      y: 210,
      width: 360,
      height: 200,
    });
  });

  it("shifts the widened area to stay inside the viewport", () => {
    expect(clipAround([{ x: 790, y: 590, width: 40, height: 40 }], 8, viewport)).toEqual({
      x: 440,
      y: 400,
      width: 360,
      height: 200,
    });
    expect(
      clipAround([{ x: 0, y: 0, width: 10, height: 10 }], 0, { width: 100, height: 50 }),
    ).toEqual({ x: 0, y: 0, width: 100, height: 50 });
  });

  it("gives null for no rectangle or an empty area", () => {
    expect(clipAround([], 8, viewport)).toBeNull();
    expect(clipAround([{ x: 900, y: 10, width: 10, height: 10 }], 0, viewport)).toBeNull();
  });
});

describe("isSameRender", () => {
  it("allows 2 CSS pixels, scaled by the density", () => {
    expect(isSameRender(2, 1)).toBe(true);
    expect(isSameRender(3, 1)).toBe(false);
    expect(isSameRender(8, 2)).toBe(true);
    expect(isSameRender(9, 2)).toBe(false);
  });
});

describe("fileKey", () => {
  it("joins a slug of the label and a hash of the key", () => {
    expect(fileKey("Button [menuitem] disabled", "a")).toMatch(
      /^button-menuitem-disabled-[0-9a-f]{6}$/,
    );
    expect(fileKey("Button", "a")).not.toBe(fileKey("Button", "b"));
    expect(fileKey("…", "a")).toMatch(/^element-/);
  });
});

describe("registerElement", () => {
  afterEach(() => takeStates("/report"));

  it("captures a type once per viewport and notes the other pages", () => {
    const store = storeFor("/report");
    const first = registerElement(store, job("home"), element("k"), false);
    expect(first.kind).toBe("new");
    expect(registerElement(store, job("about"), element("k"), false)).toEqual({ kind: "seen" });
    expect(registerElement(store, job("about"), element("k"), false)).toEqual({ kind: "seen" });
    expect(registerElement(store, job("home"), element("k"), false)).toEqual({ kind: "seen" });
    expect(registerElement(store, job("home", "mobile"), element("k"), false).kind).toBe("new");
    if (first.kind !== "new") throw new Error("expected a new entry");
    expect(first.entry).toMatchObject({
      label: "Button",
      occurrences: 2,
      alsoOn: ["about"],
      page: { routeKey: "home" },
    });
  });

  it("captures a type again for each persona, with the persona in the entry", () => {
    const store = storeFor("/report");
    expect(registerElement(store, job("home"), element("k"), false).kind).toBe("new");
    const agence = registerElement(
      store,
      { ...job("home"), persona: "agence" },
      element("k"),
      false,
    );
    if (agence.kind !== "new") throw new Error("expected a new entry");
    expect(agence.entry.persona).toBe("agence");
    expect(
      registerElement(store, { ...job("about"), persona: "agence" }, element("k"), false),
    ).toEqual({ kind: "seen" });
    expect(agence.entry.alsoOn).toEqual(["about"]);
  });

  it("skips new types once the page is full, but still notes seen ones", () => {
    const store = storeFor("/report");
    registerElement(store, job("home"), element("a"), false);
    expect(registerElement(store, job("about"), element("a"), true)).toEqual({ kind: "seen" });
    expect(registerElement(store, job("about"), element("b"), true)).toEqual({ kind: "skipped" });
    expect(store.items.size).toBe(1);
  });

  it("notes a type shown only on hover", () => {
    const store = storeFor("/report");
    const hidden = registerElement(store, job("home"), { ...element("h"), reveal: "hover" }, false);
    const plain = registerElement(store, job("home"), element("p"), false);
    if (hidden.kind !== "new" || plain.kind !== "new") throw new Error("expected new entries");
    expect(hidden.entry.reveal).toBe("hover");
    expect("reveal" in plain.entry).toBe(false);
  });

  it("captures a type seen elsewhere when its page asked for it (`own`)", () => {
    const store = storeFor("/report");
    registerElement(store, job("home"), element("k"), false);
    const own = registerElement(store, job("about"), element("k"), false, true);
    if (own.kind !== "new") throw new Error("expected a new entry");
    expect(own.entry).toMatchObject({ variants: true, page: { routeKey: "about" } });
    expect(registerElement(store, job("team"), element("k"), false, true).kind).toBe("new");
    expect(registerElement(store, job("about"), element("k"), false, true).kind).toBe("seen");
    // Incomplet : il ne remplace pas l'exemplaire du type dans une capture complète.
    seedStates("/other", [own.entry]);
    expect(registerElement(storeFor("/other"), job("team"), element("k"), false).kind).toBe("new");
    takeStates("/other");
  });

  it("keeps one store per report directory", () => {
    registerElement(storeFor("/report"), job("home"), element("a"), false);
    expect(storeFor("/other").items.size).toBe(0);
    takeStates("/other");
  });
});

describe("writeStatesJson", () => {
  let cleanup = () => {};
  afterEach(() => cleanup());

  it("writes items and page notes, then forgets the run", () => {
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    const store = storeFor(temp.dir);
    registerElement(store, job("home"), element("a"), false);
    const page = {
      route: "/home",
      routeKey: "home",
      url: "",
      locale: "en",
      viewport: "desktop",
      found: 1,
      captured: 1,
      duplicates: 0,
      truncated: false,
      ms: 5,
    };
    recordPage(store, { ...page, ms: 1 });
    recordPage(store, page);
    const data = writeStatesJson(temp.dir);
    expect(data.items).toHaveLength(1);
    expect(data.pages).toEqual([page]);
    expect(JSON.parse(readFileSync(path.join(temp.dir, "states.json"), "utf8"))).toEqual(data);
    expect(writeStatesJson(temp.dir)).toEqual({ items: [], pages: [] });
  });
});

describe("collectElements (real browser)", () => {
  it("marks the first element of each type and finds openable triggers", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    try {
      const page = await browser.newPage();
      await page.setContent(`
        <style>.b{padding:4px}.red{color:red}</style>
        <button class="b" data-component="Button">One</button>
        <button class="b" data-component="Button">Two</button>
        <button class="b red">Red</button>
        <button aria-haspopup="menu" aria-expanded="false">Menu</button>
        <button class="danger" aria-haspopup="menu">Delete all</button>
        <form><button class="send" aria-expanded="false">Send</button></form>
        <button disabled>Off</button>
        <input placeholder="Search">
        <div data-dev><button>Dev</button></div>
        <button aria-hidden="true">Hidden</button>
        <button style="display:none">None</button>`);
      const found = await page.evaluate(collectElements, {
        attr: "data-test-id",
        dangerSource: "delete",
        ignore: ["[data-dev]"],
        componentAttribute: "data-component",
      });
      const byText = Object.fromEntries(found.map((e) => [e.text, e]));
      expect(Object.keys(byText).sort()).toEqual([
        "Delete all",
        "Menu",
        "Off",
        "One",
        "Red",
        "Search",
        "Send",
        "Two",
      ]);
      expect(byText.One).toMatchObject({ component: "Button", occurrences: 2, openable: false });
      // Même type, autre texte : gardé comme variante (à ouvrir seulement).
      expect(byText.Two).toMatchObject({ variant: true, key: byText.One!.key });
      expect(byText.One!.variant).toBeUndefined();
      expect(byText.Red!.component).toBe("button");
      expect(byText.Menu).toMatchObject({ openable: true, popup: true });
      expect(byText["Delete all"]!.openable).toBe(false);
      expect(byText.Send!.openable).toBe(false);
      expect(byText.Off).toMatchObject({ disabled: true, label: "button disabled" });
      expect(byText.Search).toMatchObject({ isField: true, label: "input (text)" });
      expect(await page.locator("[data-test-id]").count()).toBe(found.length);
    } finally {
      await browser.close();
    }
  });
});

describe("frameLabel", () => {
  it("gives the URL, or the name for about:blank and srcdoc frames", () => {
    expect(frameLabel({ url: () => "http://app.localhost/preview", name: () => "p" })).toBe(
      "http://app.localhost/preview",
    );
    expect(frameLabel({ url: () => "about:srcdoc", name: () => "preview" })).toBe("preview");
    expect(frameLabel({ url: () => "about:blank", name: () => "" })).toBe("iframe");
  });
});

describe("captureStates (real browser)", () => {
  let cleanup = () => {};
  afterEach(() => cleanup());

  it("plays iframes, hover-revealed triggers, every menu item and submenus, and never writes", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    const posts: string[] = [];
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
      const html = `<style>
          button { padding: 4px 8px; } button:hover { background: #cde; }
          .card { position: relative; width: 300px; height: 60px; border: 1px solid #ccc; }
          .more { display: none; } .card:hover .more { display: inline-block; }
          [role=menu] { border: 1px solid #999; background: #fff; padding: 4px; width: 160px; }
          [role=menuitem] { display: block; width: 100%; border: 0; background: none; }
          [role=menuitem]:hover { background: #def; }
          .cover { position: absolute; left: 0; top: 200px; width: 400px; height: 60px; background: #333; }
        </style>
        <div class="card">Comment <button class="more" aria-label="More actions" aria-haspopup="menu" aria-expanded="false">…</button></div>
        <button class="under" style="position:absolute;left:20px;top:215px">Under banner</button>
        <div class="cover"></div>
        <iframe srcdoc="<style>.cta{background:green;color:#fff}.cta:hover{background:#050}</style><button class=cta>Contact</button>" style="position:absolute;left:450px;top:20px;width:300px;height:120px;border:0" name="preview"></iframe>
        <script>
          const more = document.querySelector(".more");
          more.addEventListener("click", () => {
            more.setAttribute("aria-expanded", "true");
            const menu = document.createElement("div");
            menu.setAttribute("role", "menu");
            menu.innerHTML = '<button role="menuitem">Edit</button><button role="menuitem" class="share" aria-haspopup="menu" aria-expanded="false">Share</button><button role="menuitem" style="color:red">Delete</button>';
            more.parentElement.after(menu);
            menu.querySelector(".share").addEventListener("click", (e) => {
              const sub = document.createElement("div");
              sub.setAttribute("role", "menu");
              sub.innerHTML = '<button role="menuitem" style="color:blue">By email</button>';
              menu.after(sub);
            });
            menu.querySelector("[style]").addEventListener("click", () => fetch("/delete", { method: "POST" }));
            document.addEventListener("keydown", (e) => { if (e.key === "Escape") { document.querySelectorAll("[role=menu]").forEach((m) => m.remove()); more.setAttribute("aria-expanded", "false"); } });
          });
        </script>`;
      await page.route("http://app.localhost/**", (route) => {
        if (route.request().method() !== "GET") posts.push(route.request().url());
        return route.fulfill({ contentType: "text/html", body: html });
      });
      const load = async () => {
        await page.goto("http://app.localhost/home");
        await page.waitForLoadState("load");
      };
      await load();
      const progress: string[] = [];
      const note = await captureStates(page, job("home"), temp.dir, {
        max: 50,
        timeoutMs: 60_000,
        reload: load,
        ignore: [],
        componentAttribute: "data-component",
        frames: true,
        progress: (message) => progress.push(message),
      });
      const data = writeStatesJson(temp.dir);
      const byText = Object.fromEntries(data.items.map((i) => [i.text, i]));
      expect(note).toMatchObject({ captured: data.items.length });
      // Bouton du frame : capturé, frame noté.
      expect(byText.Contact).toMatchObject({ frame: "preview" });
      expect(byText.Contact!.states.hover?.file).toBeTruthy();
      // Bouton révélé au survol de sa carte : capturé, menu ouvert.
      expect(byText["More actions"]!.error).toBeUndefined();
      expect(byText["More actions"]!.states.rest?.file).toBeTruthy();
      expect(byText["More actions"]!.states.open?.file).toBeTruthy();
      // Chaque type d'item du menu, et le sous-menu ouvert avec son item.
      for (const text of ["Edit", "Share", "Delete", "By email"])
        expect(byText[text]?.states.rest?.file, text).toBeTruthy();
      expect(byText.Share!.states.open?.file).toBeTruthy();
      // Bannière qui couvre le bouton : masquée le temps de la capture.
      expect(byText["Under banner"]!.error).toBeUndefined();
      expect(
        Object.values(byText).every((i) => i.frame === undefined || i.frame === "preview"),
      ).toBe(true);
      // Jamais de clic sur « Delete », aucune écriture.
      expect(posts).toEqual([]);
      // Log en direct : éléments trouvés, puis chaque élément et chaque menu.
      expect(progress[0]).toMatch(/^states: \d+ elements found$/);
      expect(progress).toContain("states: element 1 (hover, focus, active)");
      expect(progress.some((m) => /^states: menu 1\/\d+$/.test(m))).toBe(true);
    } finally {
      await browser.close();
    }
  }, 60_000);

  it("captures only the chosen states, and the elements that have them", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
      const html = `<style>.a:hover { background: #cde; } [role=menu] { width: 160px; background: #eee; }</style>
        <button class="a">Save</button>
        <button>Next</button>
        <button disabled style="color:blue">Off</button>
        <button class="t" style="color:green">Help</button>
        <button id="m" aria-haspopup="menu" aria-expanded="false">Menu</button>
        <script>
          // « Menu » a le même type que « Next » : son menu compte quand même.
          const help = document.querySelector(".t");
          help.onmouseenter = () => { const b = document.createElement("div"); b.className = "tip"; b.style.cssText = "width:120px;height:30px;background:#ffd"; b.textContent = "Bubble"; document.body.append(b); };
          help.onmouseleave = () => document.querySelector(".tip")?.remove();
          const menu = document.querySelector("#m");
          menu.onclick = () => { const m = document.createElement("div"); m.setAttribute("role", "menu"); m.innerHTML = '<button role="menuitem">Edit</button>'; menu.after(m); menu.setAttribute("aria-expanded", "true"); };
          document.onkeydown = (e) => { if (e.key === "Escape") { document.querySelector("[role=menu]")?.remove(); menu.setAttribute("aria-expanded", "false"); } };
        </script>`;
      await page.route("http://app.localhost/**", (route) =>
        route.fulfill({ contentType: "text/html", body: html }),
      );
      const load = async () => {
        await page.goto("http://app.localhost/home");
      };
      const statesFor = async (only: VariantKey[]) => {
        await load();
        await captureStates(page, job("home"), temp.dir, {
          max: 50,
          timeoutMs: 60_000,
          only,
          reload: load,
          ignore: [],
          componentAttribute: "data-component",
        });
        const { items } = writeStatesJson(temp.dir);
        return Object.fromEntries(items.map((i) => [i.text, Object.keys(i.states)]));
      };
      expect(await statesFor(["hover"])).toEqual({
        Save: ["rest", "hover"],
        Next: ["rest", "hover"],
        Help: ["rest", "hover"],
      });
      const open = await statesFor(["open"]);
      expect(Object.keys(open)).toEqual(["Menu"]);
      expect(open.Menu).toEqual(["rest", "open", "open-hover", "open-active", "open-focus"]);
      expect(await statesFor(["tooltip"])).toEqual({ Help: ["rest", "tooltip"], Bubble: ["rest"] });
    } finally {
      await browser.close();
    }
  }, 60_000);

  it("captures toggles once checked, without a write, and puts the page back", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
      const html = `<style>
          .sr { position: absolute; width: 1px; height: 1px; opacity: 0 }
          .box { display: inline-block; width: 90px; height: 24px; background: #eee }
          .sr:checked + .box { background: #60f }
          [role=switch] { width: 60px; height: 24px; background: #ccc }
          [role=switch][aria-checked=true] { background: #0a0 }
        </style>
        <p><label><input type="checkbox" class="sr"><span class="box">Terms</span></label></p>
        <p><input type="radio" name="plan" checked aria-label="Free"><input type="radio" name="plan" aria-label="Pro"></p>
        <p><input type="checkbox" class="on" checked aria-label="News"></p>
        <p><button role="switch" aria-checked="false" id="s">Alerts</button></p>
        <p><button role="switch" aria-checked="false" id="dead" style="border:0">Stuck</button></p>
        <p><button>Plain</button></p>
        <script>
          window.log = [];
          document.onclick = (e) => e.target.matches("input, button") && log.push(e.target.id || e.target.type);
          const s = document.querySelector("#s");
          // Réglage enregistré : optimiste, puis remis si l'écriture échoue.
          s.onclick = () => {
            const on = s.getAttribute("aria-checked") === "true";
            s.setAttribute("aria-checked", String(!on));
            localStorage.setItem("alerts", String(!on));
            fetch("/save", { method: "POST" }).catch(() => s.setAttribute("aria-checked", "false"));
          };
        </script>`;
      const posts: string[] = [];
      let loads = 0;
      await page.route("http://app.localhost/**", (route) => {
        if (route.request().method() === "POST") posts.push(route.request().url());
        return route.fulfill({ contentType: "text/html", body: html });
      });
      const load = async () => {
        loads++;
        await page.goto("http://app.localhost/home");
      };
      const statesFor = async (only?: VariantKey[]) => {
        await load();
        await captureStates(page, job("home"), temp.dir, {
          max: 50,
          timeoutMs: 60_000,
          only,
          reload: load,
          ignore: [],
          componentAttribute: "data-component",
        });
        return Object.fromEntries(writeStatesJson(temp.dir).items.map((i) => [i.text, i.states]));
      };
      const settings = { ignore: [], componentAttribute: "data-component" };
      await page.setContent("<button>Save</button><input type=checkbox disabled>");
      expect(await hasToggles(page, settings)).toBe(false);
      await load();
      expect(await hasToggles(page, settings)).toBe(true);
      const states = await statesFor(["checked"]);
      expect(Object.keys(states).sort()).toEqual(["Alerts", "News", "Pro", "Terms"]);
      for (const text of ["Alerts", "Pro", "Terms", "News"])
        expect(states[text]!.checked?.file, text).toBeTruthy();
      expect(states.News!.checked!.note).toBe("Shown unchecked: it is checked at rest");
      expect(states.Terms!.checked!.note).toBeUndefined();
      const png = (file?: string) => readFileSync(path.join(temp.dir, file!));
      expect(png(states.Alerts!.checked!.file)).not.toEqual(png(states.Alerts!.rest!.file));
      expect(posts).toEqual([]);
      expect(loads).toBeGreaterThan(1);
      // Réglage remis, page comme au départ.
      expect(await page.evaluate(() => localStorage.getItem("alerts"))).toBeNull();
      expect(await page.locator("#s").getAttribute("aria-checked")).toBe("false");
      expect(await page.locator(".sr").isChecked()).toBe(false);

      // `--states` : jamais de clic sur un réglage.
      const all = await statesFor();
      expect(Object.values(all).some((s) => s.checked)).toBe(false);
      expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).not.toContain(
        "s",
      );
    } finally {
      await browser.close();
    }
  }, 60_000);

  it("finds the button that shows hidden toggles, checks them, and puts the page back", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
      const html = (mode: string) => `<style>
          .off { opacity: 0; pointer-events: none }
          .pick { transition: opacity .2s }
          [role=checkbox] { display: inline-block; width: 16px; height: 16px; background: #ccc }
          [role=checkbox][aria-checked=true] { background: #60f }
        </style>
        <button id="delete">Delete selected</button>
        <button id="other">Other view</button>
        <button id="mode">${mode}</button>
        <p>Card <span class="pick off" aria-hidden="true"><span role="checkbox" aria-checked="false" tabindex="0" aria-label="Card one"></span></span></p>
        <script>
          // Gardé d'un chargement à l'autre, hors du stockage que la capture remet.
          document.onclick = (e) => {
            window.name = JSON.stringify([...JSON.parse(window.name || "[]"), e.target.id || "box"]);
          };
          const pick = document.querySelector(".pick");
          const box = document.querySelector("[role=checkbox]");
          let on = localStorage.mode === "1";
          const draw = () => {
            pick.classList.toggle("off", !on);
            pick.setAttribute("aria-hidden", String(!on));
          };
          draw();
          document.querySelector("#mode").onclick = () => {
            if (!${JSON.stringify(mode)}.startsWith("Pick")) return;
            on = !on;
            localStorage.mode = on ? "1" : "0";
            draw();
          };
          document.querySelector("#other").onclick = () => document.body.append("changed");
          box.onclick = () => {
            box.setAttribute("aria-checked", String(box.getAttribute("aria-checked") !== "true"));
            fetch("/save", { method: "POST" }).catch(() => {});
          };
        </script>`;
      let mode = "Pick cards";
      const posts: string[] = [];
      await page.route("http://app.localhost/**", (route) => {
        if (route.request().method() === "POST") posts.push(route.request().url());
        return route.fulfill({ contentType: "text/html", body: html(mode) });
      });
      const load = async () => void (await page.goto("http://app.localhost/board"));
      const lines: string[] = [];
      const checked = async () => {
        await load();
        lines.length = 0;
        await captureStates(page, job("board"), temp.dir, {
          max: 50,
          timeoutMs: 60_000,
          only: ["checked"],
          reload: load,
          ignore: [],
          componentAttribute: "data-component",
          progress: (line) => lines.push(line),
        });
        return writeStatesJson(temp.dir).items;
      };
      const clicked = () => page.evaluate(() => JSON.parse(window.name || "[]") as string[]);
      const settings = { ignore: [], componentAttribute: "data-component" };
      await load();
      expect(await hasToggles(page, settings)).toBe(true);
      expect(await hasToggles(page, { ...settings, ignore: [".pick"] })).toBe(false);
      expect(await clicked()).toEqual([]);

      const items = await checked();
      expect(items.map((i) => i.text)).toEqual(["Card one"]);
      const { rest, checked: on } = items[0]!.states;
      const png = (file?: string) => readFileSync(path.join(temp.dir, file!));
      expect(png(on!.file)).not.toEqual(png(rest!.file));
      expect(lines).toContain('states: "Pick cards" shows them');
      expect(await clicked()).toContain("box");
      expect(await clicked()).not.toContain("delete");
      expect(posts).toEqual([]);
      // Mode quitté, même gardé dans le stockage.
      expect(await page.locator(".pick").getAttribute("aria-hidden")).toBe("true");
      expect(await page.evaluate(() => localStorage.getItem("mode"))).toBeNull();

      // Aucun bouton ne les montre : le journal le dit.
      mode = "Nothing";
      expect(await checked()).toEqual([]);
      expect(lines).toContain("states: no button shows the hidden checkboxes");
      expect(lines.at(-1)).toBe(
        "states: no checkbox, radio button or switch to check on this page",
      );
      expect(await clicked()).not.toContain("delete");
    } finally {
      await browser.close();
    }
  }, 60_000);
});
