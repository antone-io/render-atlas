import { readFileSync } from "node:fs";
import path from "node:path";

import { chromium, type Browser, type Page } from "playwright";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import type { Job } from "../../../../../src/capture/jobs.js";
import { captureStates, writeStatesJson } from "../../../../../src/capture/states.js";
import { makeTempDir } from "../../../helpers.js";

const job: Job = {
  route: "/team",
  routeKey: "team",
  locale: "en",
  viewport: "desktop",
  guest: false,
  url: "http://app.localhost/team",
};

/** Fenêtre comme Headless UI : rôle sur une enveloppe sans taille, voile et panneau en `fixed`. */
const SCRIPT = `
  const $ = (s) => document.querySelector(s);
  // Gardé d'un chargement à l'autre, hors du stockage que la capture remet.
  const log = (what) => (window.name = JSON.stringify([...JSON.parse(window.name || "[]"), what]));
  document.addEventListener("click", (e) => log(e.target.id || e.target.textContent.trim()), true);
  function popup(title, body = "", { escape = true } = {}) {
    const d = document.createElement("div");
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "true");
    d.innerHTML = '<div aria-hidden="true" style="position:fixed;inset:0;background:rgba(0,0,0,.6)"></div>' +
      '<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px">' +
      '<div data-component="Modal" class="panel" style="width:320px;max-height:100%;background:#fff;display:flex;flex-direction:column">' +
      "<h2>" + title + "</h2><div style='overflow:auto'>" + body + "</div>" +
      '<p><button class="inside">Send invite</button><button class="shut">Cancel</button></p></div></div>';
    const close = () => { d.remove(); removeEventListener("keydown", key); };
    const key = (e) => escape && e.key === "Escape" && close();
    addEventListener("keydown", key);
    d.querySelector(".shut").onclick = close;
    document.body.append(d);
  }
`;

let browser: Browser | null = null;
let cleanup = () => {};
beforeAll(async () => {
  browser = await chromium.launch().catch(() => null);
});
afterAll(() => browser?.close());
afterEach(() => {
  cleanup();
  cleanup = () => {};
});

async function run(skip: () => never, body: string, more: { max?: number } = {}) {
  if (!browser) return skip();
  const temp = makeTempDir();
  cleanup = temp.cleanup;
  const page: Page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  const requests: string[] = [];
  let loads = 0;
  await page.route("http://app.localhost/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname !== "/team" || route.request().method() !== "GET")
      requests.push(`${route.request().method()} ${pathname}`);
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><body>${body}</body>`.replace("<script>", `<script>${SCRIPT}`),
    });
  });
  const load = async () => {
    loads++;
    await page.goto(job.url);
  };
  await load();
  const lines: string[] = [];
  const note = await captureStates(page, job, temp.dir, {
    max: more.max ?? 40,
    timeoutMs: 60_000,
    only: ["popup"],
    reload: load,
    ignore: [],
    componentAttribute: "data-component",
    progress: (line) => lines.push(line),
  });
  const items = writeStatesJson(temp.dir).items;
  const clicks = await page.evaluate(() => JSON.parse(window.name || "[]") as string[]);
  return {
    page,
    items,
    names: items.map((i) => `${i.shownBy?.text} → ${i.text}`),
    clicks,
    lines,
    note,
    requests,
    loads: () => loads,
    png: (file?: string) => readFileSync(path.join(temp.dir, file!)),
  };
}

describe("popupStates", () => {
  it("captures the whole window of each safe button, and closes it", async (ctx) => {
    const r = await run(
      () => ctx.skip(),
      `<button id="new">New</button><button id="none">Nothing</button>
       <button id="stuck">Rename</button>
       <button id="delete">Delete site</button><button id="leave">Quitter l'espace</button>
       <button id="trash"><svg class="lucide lucide-trash-2" width="16" height="16"></svg></button>
       <button id="dl">Télécharger</button><a href="/other" id="link">Other</a>
       <form action="/send"><button id="submit">Submit</button></form>
       <script>
         $("#new").onclick = () => popup("New site", "<div style='height:1500px'>Long</div>");
         $("#stuck").onclick = () => popup("Rename it", "", { escape: false });
       </script>`,
    );
    expect(r.names).toEqual(["New → New site", "Rename → Rename it"]);
    expect(r.items[0]).toMatchObject({ component: "Modal", label: "Modal [dialog]" });
    expect(r.items[0]!.file).toMatch(/^new-new-site-/);
    // Contenu qui défile compris, écran remis.
    expect(r.items[0]!.states.popup!.height).toBeGreaterThan(1500);
    expect(r.items[0]!.states.popup!.width).toBeLessThan(400);
    expect(r.page.viewportSize()).toEqual({ width: 900, height: 600 });
    expect(await r.page.locator("[role=dialog]").count()).toBe(0);
    expect(new Set(r.clicks)).toEqual(new Set(["new", "none", "stuck", "Cancel"]));
    expect(r.loads()).toBe(1);
    await r.page.close();
  }, 60_000);

  it("keeps one image for the same window, and ignores one that is already open", async (ctx) => {
    const r = await run(
      () => ctx.skip(),
      `<div role="dialog" style="position:fixed;right:0;bottom:0;width:200px;height:80px;background:#eee">
         Cookies <button id="ok">Got it</button></div>
       <button class="edit" aria-label="Edit Alpha">e</button><button class="edit" aria-label="Edit Beta">e</button>
       <button id="none">Nothing</button>
       <script>
         for (const b of document.querySelectorAll(".edit"))
           b.onclick = () => popup("Edit “" + b.ariaLabel.slice(5) + "”");
       </script>`,
    );
    expect(r.names).toEqual(["Edit Alpha → Edit “Alpha”"]);
    expect(r.clicks).not.toContain("ok");
    await r.page.close();
  }, 60_000);

  it("opens the windows of the menu rows, except the destructive ones", async (ctx) => {
    const r = await run(
      () => ctx.skip(),
      `<button id="more" aria-haspopup="menu">Actions</button>
       <script>
         $("#more").onclick = () => {
           const m = document.createElement("div");
           m.setAttribute("role", "menu");
           m.innerHTML = '<div role="menuitem" tabindex="0" id="invite">Invite</div><div role="menuitem" tabindex="0" id="copy">Copy</div><div role="menuitem" tabindex="0" id="revoke">Revoke</div>';
           const close = () => { m.remove(); removeEventListener("keydown", close); };
           addEventListener("keydown", close);
           m.onclick = (e) => { close(); if (e.target.id === "invite") popup("Invite a member"); };
           document.body.append(m);
         };
       </script>`,
    );
    expect(r.names).toEqual(["Actions > Invite → Invite a member"]);
    expect(r.clicks).toContain("copy");
    expect(r.clicks).not.toContain("revoke");
    await r.page.close();
  }, 60_000);

  it("sends no write, never leaves the page, and restores the browser settings", async (ctx) => {
    const r = await run(
      () => ctx.skip(),
      `<button id="post">Post</button><button id="beacon">Beacon</button>
       <button id="go">Go</button><button id="tab">New tab</button>
       <button id="theme">Theme</button><button id="last">Last</button>
       <script>
         $("#post").onclick = () => fetch("/save", { method: "POST" }).catch(() => {});
         $("#beacon").onclick = () => navigator.sendBeacon("/beacon", "x");
         $("#go").onclick = () => (location.href = "/logout");
         $("#tab").onclick = () => window.open("/tab");
         $("#theme").onclick = () => { localStorage.theme = "light"; document.cookie = "theme=light"; };
         $("#last").onclick = () => popup("Last one " + (localStorage.theme || "dark") + document.cookie);
       </script>`,
    );
    expect(r.names).toEqual(["Last → Last one dark"]);
    expect(r.requests).toEqual([]);
    expect(r.page.url()).toBe(job.url);
    expect(r.page.context().pages()).toHaveLength(1);
    expect(r.lines).toContain("states: 2 writes blocked (POST /save, POST /beacon)");
    await r.page.close();
  }, 60_000);

  it("closes a section with the same button, and tries filters last", async (ctx) => {
    const r = await run(
      () => ctx.skip(),
      `<button id="fold">Section</button><div id="body"></div>
       <button id="mode">Select</button>
       <button id="sort" aria-haspopup="menu">Sort</button><p id="order">Recent</p>
       <button id="new">New</button>
       <script>
         let open = true;
         const draw = () => ($("#body").innerHTML = open ? "<button class=inner>Inner</button><p>Text</p>" : "");
         draw();
         $("#fold").onclick = () => { open = !open; draw(); };
         $("#body").onclick = () => popup("Inner window");
         // Même bouton, autre libellé : jamais cliqué une seconde fois.
         $("#mode").onclick = (e) => { log("mode:" + e.target.textContent); e.target.textContent = "Delete all"; };
         $("#sort").onclick = () => {
           const m = document.createElement("div");
           m.setAttribute("role", "menu");
           m.innerHTML = ["Oldest", "Name"].map((t) => '<div role="menuitem" tabindex="0">' + t + "</div>").join("");
           m.onclick = (e) => { $("#order").replaceChildren(Object.assign(document.createElement("b"), { textContent: e.target.textContent })); m.remove(); };
           addEventListener("keydown", () => m.remove(), { once: true });
           document.body.append(m);
         };
         $("#new").onclick = () => popup("New site");
       </script>`,
    );
    expect(r.names).toEqual(["Inner → Inner window", "New → New site"]);
    expect(r.clicks).not.toContain("mode:Delete all");
    expect(r.clicks.filter((id) => id === "fold")).toHaveLength(2);
    // Tri : la deuxième ligne passe après « New ».
    expect(r.clicks.indexOf("Name")).toBeGreaterThan(r.clicks.indexOf("new"));
    // Un rechargement pour le mode, un par ligne de tri.
    expect(r.loads()).toBe(4);
    await r.page.close();
  }, 60_000);

  it("says when nothing opens, and stops at the limit", async (ctx) => {
    const none = await run(() => ctx.skip(), `<button>Plain</button><script></script>`);
    expect(none.items).toEqual([]);
    expect(none.lines.at(-1)).toBe("states: no new pop-up on this page");
    await none.page.close();
    cleanup();
    const two = await run(
      () => ctx.skip(),
      `<button id="a">One</button><button id="b">Two</button>
       <script>$("#a").onclick = () => popup("One"); $("#b").onclick = () => popup("Two");</script>`,
      { max: 1 },
    );
    expect(two.names).toEqual(["One → One"]);
    expect(two.note).toMatchObject({ captured: 1, truncated: true });
    await two.page.close();
  }, 60_000);
});
