import { chromium } from "playwright";
import { afterEach, describe, expect, it } from "vitest";

import type { Job } from "../../../../../src/capture/jobs.js";
import { captureStates, writeStatesJson } from "../../../../../src/capture/states.js";
import { makeTempDir } from "../../../helpers.js";

const job: Job = {
  route: "/notes",
  routeKey: "notes",
  locale: "en",
  viewport: "desktop",
  guest: false,
  url: "http://app.localhost/notes",
};

// Aperçu d'un site dans une iframe plein cadre, épingles de l'app par-dessus, bulle montrée en JS.
const html = `<style>
    body { margin: 0; font: 14px sans-serif; }
    .stage { position: relative; width: 600px; height: 400px; margin: 20px; }
    .stage iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
    .pin { position: absolute; width: 24px; height: 24px; border-radius: 50%; background: #e33; cursor: pointer; }
    .layer { position: absolute; z-index: 80; pointer-events: none; opacity: 0; }
    .bubble { pointer-events: auto; width: 200px; background: #fff; border: 1px solid #888; border-radius: 8px; padding: 8px; }
    .reply { background: #36c; color: #fff; } .reply:hover { background: #024; }
    .resolve { background: #eee; } .resolve:hover { background: #ccc; }
    .note { display: inline-block; margin: 0 20px; padding: 6px; border: 1px solid #999; }
    .panel { position: absolute; left: 700px; top: 40px; width: 180px; padding: 8px; background: #ffd; border: 1px solid #aa0; }
    .theme { margin-left: 20px; }
  </style>
  <div class="stage">
    <iframe name="site" srcdoc="<style>.inside{background:green;color:#fff}.inside:hover{background:#050}</style><button class=inside>Inside site</button>"></iframe>
    <div class="pin" style="left: 100px; top: 100px"></div>
    <div class="pin" style="left: 300px; top: 200px"></div>
    <div class="layer"></div>
  </div>
  <div class="note" role="button" tabindex="0">Open note</div>
  <button class="theme">Theme</button>
  <button class="mode" aria-pressed="false">Files</button>
  <button class="remove">Remove pin</button>
  <script>
    const layer = document.querySelector(".layer");
    const show = (pin) => {
      layer.innerHTML = '<div class="bubble" data-component="CommentBubble"><p>Super Admin</p><button class="reply">Reply</button> <button class="resolve">Resolve</button></div>';
      layer.style.left = pin.style.left;
      layer.style.top = parseInt(pin.style.top) + 30 + "px";
      // Placée d'abord, montrée à l'image suivante (comme une bulle suivie en JS).
      requestAnimationFrame(() => requestAnimationFrame(() => (layer.style.opacity = "1")));
    };
    const hide = () => { layer.style.opacity = "0"; layer.innerHTML = ""; };
    for (const pin of document.querySelectorAll(".pin")) {
      pin.addEventListener("mouseenter", () => show(pin));
      pin.addEventListener("mouseleave", () => setTimeout(hide, 50));
    }
    document.querySelector(".note").addEventListener("click", () => {
      const panel = document.createElement("div");
      panel.className = "panel";
      panel.innerHTML = '<button class="panel-action" style="color:#a00">Panel action</button>';
      document.body.append(panel);
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") panel.remove(); }, { once: true });
    });
    // Bascule et action destructive : jamais cliquées.
    for (const sel of [".mode", ".remove"]) document.querySelector(sel).addEventListener("click", () => (window.clicked = sel));
    document.querySelector(".theme").addEventListener("click", () => {
      localStorage.setItem("theme", "dark");
      document.body.style.background = "#222";
    });
  </script>`;

describe("captureStates: content shown by JS (real browser)", () => {
  let cleanup = () => {};
  afterEach(() => cleanup());

  it("captures a bubble shown over an iframe, its buttons, a clicked panel, and skips the iframe content", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    const posts: string[] = [];
    try {
      const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
      await page.route("http://app.localhost/**", (route) => {
        if (route.request().method() !== "GET") posts.push(route.request().url());
        return route.fulfill({ contentType: "text/html", body: html });
      });
      let loads = 0;
      const load = async () => {
        loads++;
        await page.goto("http://app.localhost/notes");
        await page.waitForLoadState("load");
      };
      await load();
      await captureStates(page, job, temp.dir, {
        max: 50,
        timeoutMs: 60_000,
        reload: load,
        ignore: [],
        componentAttribute: "data-component",
      });
      const data = writeStatesJson(temp.dir);
      const byText = Object.fromEntries(data.items.map((i) => [i.text, i]));
      // Rien de l'iframe (site affiché) par défaut.
      expect(byText["Inside site"]).toBeUndefined();
      expect(data.items.every((i) => i.frame === undefined)).toBe(true);
      // Épingle posée sur l'iframe : trouvée, une seule pour les deux, capturée avec sa bulle.
      const pins = data.items.filter((i) => i.label.includes("clickable"));
      expect(pins).toHaveLength(1);
      expect(pins[0]!.occurrences).toBe(2);
      expect(pins[0]!.states.tooltip?.file).toBeTruthy();
      // Bulle : une entrée à part (une seule pour les deux épingles), type du composant.
      const bubbles = data.items.filter((i) => i.component === "CommentBubble");
      expect(bubbles).toHaveLength(1);
      expect(bubbles[0]).toMatchObject({ shownBy: { action: "hover" } });
      expect(bubbles[0]!.text).toContain("Super Admin");
      expect(bubbles[0]!.states.rest?.file).toBeTruthy();
      // Boutons de la bulle : états forcés.
      for (const text of ["Reply", "Resolve"]) {
        expect(byText[text]?.shownBy?.action, text).toBe("hover");
        expect(byText[text]!.states.hover?.file, text).toBeTruthy();
      }
      // Panneau montré au clic (sans rôle ARIA) : état ouvert, panneau et son bouton.
      expect(byText["Open note"]!.states.open?.file).toBeTruthy();
      expect(byText["Panel action"]).toMatchObject({ shownBy: { action: "click" } });
      expect(data.items.some((i) => i.label === "div appeared" && i.text === "Panel action")).toBe(
        true,
      );
      // Clic qui écrit le stockage : annulé, page rechargée.
      expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
      expect(
        await page.evaluate(() => (window as unknown as { clicked?: string }).clicked),
      ).toBeUndefined();
      expect(loads).toBeGreaterThan(1);
      expect(posts).toEqual([]);
    } finally {
      await browser.close();
    }
  }, 90_000);

  it("opens same-look triggers with a new text once and captures new dialogs; measures hidden checkboxes on their label", async (ctx) => {
    const browser = await chromium.launch().catch(() => null);
    if (!browser) return ctx.skip();
    const temp = makeTempDir();
    cleanup = temp.cleanup;
    const page2 = `<style>
        body { font: 14px sans-serif; }
        .add { background: #36c; color: #fff; padding: 6px; border: 0; }
        .dlg { position: fixed; top: 120px; left: 120px; width: 300px; padding: 12px; background: #fff; border: 1px solid #888; }
        .ok { background: #0a0; color: #fff; } .ok:hover { background: #060; }
        .cancel { background: #eee; } .cancel:hover { background: #ccc; }
        .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
        .mark { display: inline-block; width: 14px; height: 14px; border: 1px solid #999; }
        .sr:hover + .mark { background: #fdd; } .sr:focus-visible + .mark { outline: 2px solid blue; }
      </style>
      <button class="add" data-dialog="A">Add breakpoint</button>
      <button class="add" data-dialog="B">New link</button>
      <button class="add" data-dialog="B">New link</button>
      <label class="box"><input type="checkbox" class="sr"><span class="mark"></span> Notify</label>
      <script>
        for (const b of document.querySelectorAll(".add")) b.addEventListener("click", () => {
          window.opened = (window.opened || 0) + 1;
          const d = document.createElement("div");
          d.className = "dlg";
          d.setAttribute("role", "dialog");
          d.innerHTML = b.dataset.dialog === "A" ? '<p>Breakpoint</p><button class="ok">Save</button>' : '<p>Link</p><button class="cancel">Cancel</button>';
          document.body.append(d);
          document.addEventListener("keydown", (e) => { if (e.key === "Escape") d.remove(); }, { once: true });
        });
      </script>`;
    try {
      const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
      await page.route("http://app.localhost/**", (route) =>
        route.fulfill({ contentType: "text/html", body: page2 }),
      );
      const load = () => page.goto("http://app.localhost/notes").then(() => undefined);
      await load();
      await captureStates(page, job, temp.dir, {
        max: 50,
        timeoutMs: 60_000,
        reload: load,
        ignore: [],
        componentAttribute: "data-component",
      });
      const data = writeStatesJson(temp.dir);
      const byText = Object.fromEntries(data.items.map((i) => [i.text, i]));
      // Déclencheur de même type : pas d'entrée à lui, mais sa modale (nouvelle) et ses boutons.
      expect(byText["New link"]).toBeUndefined();
      expect(byText["Add breakpoint"]!.states.open?.file).toBeTruthy();
      const dialogs = data.items.filter((i) => i.label === "div [dialog] appeared");
      expect(dialogs.map((d) => d.text).sort()).toEqual(["Breakpoint Save", "Link Cancel"]);
      expect(byText.Cancel).toMatchObject({ shownBy: { text: "New link", action: "click" } });
      expect(byText.Cancel!.states.hover?.file).toBeTruthy();
      // Un clic par texte : « Add breakpoint » puis un seul « New link ».
      expect(
        await page.evaluate(() => (window as unknown as { opened?: number }).opened ?? 0),
      ).toBeLessThanOrEqual(2);
      // Case cachée (sr-only) : états forcés sur l'input, vus sur son label.
      const box = data.items.find((i) => i.label === "input (checkbox)")!;
      expect(box.text).toBe("Notify");
      expect(box.states.hover?.file).toBeTruthy();
      expect(box.states.focus?.file).toBeTruthy();
    } finally {
      await browser.close();
    }
  }, 90_000);
});
