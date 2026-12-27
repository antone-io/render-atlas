import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Frame, Page } from "playwright";

import type { StateKey, StatesItem, VariantKey } from "../../report/states-types.js";
import type { Collected } from "./collect.js";
import {
  adoptPanelItems,
  ancestorIdsOf,
  clearPanelMarks,
  diffPixels,
  frameBox,
  intersect,
  markFirstItem,
  markPanels,
  newPanels,
  nodeIdOf,
  rectOf,
  selectorOf,
  settle,
  toPage,
  wholePixels,
  type FrameBox,
  type FrameScope,
  type FrameScopes,
  type MarkedRect,
} from "./dom.js";
import { clipAround, isSameRender, MIN_CLIP, type Rect, type Viewport } from "./store.js";

export const MARGIN = 8;
export const PANEL_MARGIN = 16;
const FORCED: Array<{ state: VariantKey; pseudo: string[]; field?: string[] }> = [
  { state: "hover", pseudo: ["hover"] },
  { state: "focus", pseudo: ["focus-visible"], field: ["focus", "focus-visible"] },
  { state: "active", pseudo: ["hover", "active"] },
];
/** États forcés demandés (`only` absent : tous). Aucun : pas d'éléments à capturer dans un menu ouvert. */
export const forcedKeys = (wants: StatesContext["wants"]) =>
  FORCED.map(({ state }) => state).filter(wants);
/** Ancêtres essayés pour révéler un élément montré au survol de son parent. */
const REVEAL_DEPTH = 8;
/** Marqueur de la collecte des items d'un menu ouvert (distinct de `ATTR`). */
export const ITEM_ATTR = "data-atlas-item";
/** Profondeur des sous-menus ouverts (0 : menu seul). */
const SUBMENU_DEPTH = 1;
const NOT_FOUND = "element not found (DOM changed)";

/** Élément en cours, avec son marqueur (qui change si la page est remarquée) et son frame. */
export type Target = { entry: StatesItem; el: Collected; frame: Frame };

export type StatesContext = {
  page: Page;
  viewport: Viewport;
  density: number;
  outDir: string;
  /** Dossier des PNG, relatif au rapport. */
  dir: string;
  /** Sessions CDP par frame. */
  scopes: FrameScopes;
  /** Repère à nouveau les éléments et met à jour les marqueurs (et frames) des cibles. */
  remark: () => Promise<void>;
  /** Collecte des éléments d'un frame, marqueur `attr`. */
  collect: (frame: Frame, attr: string) => Promise<Collected[]>;
  /** Enregistre un élément trouvé en cours de route (item de menu) : entrée à capturer, ou null (déjà vu, limite). */
  register: (el: Collected, frame: Frame) => StatesItem | null;
  /** État demandé ? Toujours vrai avec `--states`, au choix avec `refresh --variants`. */
  wants: (key: VariantKey) => boolean;
  /** Sélecteurs ignorés et attribut du nom de composant (config). */
  ignore: string[];
  componentAttribute: string;
};

export function writeShot(
  ctx: StatesContext,
  entry: StatesItem,
  state: StateKey,
  buffer: Buffer,
  clip: Rect,
): void {
  const file = path.posix.join(ctx.dir, `${entry.file}-${state}.png`);
  mkdirSync(path.join(ctx.outDir, ctx.dir), { recursive: true });
  writeFileSync(path.join(ctx.outDir, file), buffer);
  entry.states[state] = { ...entry.states[state], file, width: clip.width, height: clip.height };
}

export const away = (ctx: StatesContext) =>
  ctx.page.mouse.move(ctx.viewport.width - 1, ctx.viewport.height - 1);
export const shot = (page: Page, clip: Rect) =>
  page.screenshot({ clip, animations: "disabled", timeout: 10_000 });
export const firstLine = (error: Error) => (error.message.split("\n")[0] ?? "error").slice(0, 160);
export const noop = async () => undefined;

/** Zone de capture (coordonnées de la page) : rectangles du frame + marge, bornée à la partie visible du frame. */
export function clipIn(
  rects: Rect[],
  margin: number,
  box: FrameBox,
  viewport: Viewport,
  min = MIN_CLIP,
): Rect | null {
  const around = clipAround(
    rects.map((r) => toPage(r, box)),
    margin,
    viewport,
    min,
  );
  const inside = around && intersect(around, box.visible);
  return inside && wholePixels(inside);
}

/**
 * Montre un élément caché jusqu'au survol d'un parent (`opacity-0`, `invisible`, `hidden` +
 * `group-hover`) : survol et focus-within forcés sur les ancêtres, du parent vers le haut, puis
 * vrai survol des ancêtres (révélation en JS). Rend la fonction qui annule le forçage.
 */
export async function reveal(
  ctx: StatesContext,
  scope: FrameScope,
  frame: Frame,
  el: Collected,
): Promise<() => Promise<unknown>> {
  const { id } = el;
  // Input caché derrière un substitut visible : rien à révéler.
  if (el.proxy) return noop;
  const first = await rectOf(frame, id);
  if (!first?.hidden) return noop;
  const shown = async () => {
    await settle(frame);
    const r = await rectOf(frame, id);
    return Boolean(r && !r.hidden);
  };
  const forced: number[] = [];
  const release = async () => {
    for (const nodeId of forced.splice(0))
      await scope.cdp
        .send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] })
        .catch(() => undefined);
  };
  for (const nodeId of await ancestorIdsOf(scope, id, REVEAL_DEPTH).catch((): number[] => [])) {
    await scope.cdp.send("CSS.forcePseudoState", {
      nodeId,
      forcedPseudoClasses: ["hover", "focus-within"],
    });
    forced.push(nodeId);
    if (await shown()) return release;
  }
  await release();
  // Révélation par la souris (mouseenter en JS) : vrai survol de l'ancêtre visible repéré par la
  // collecte (`revealHost`), sinon des ancêtres un à un.
  if (el.revealHost) {
    await frame
      .locator(el.revealHost)
      .first()
      .hover({ timeout: 1000 })
      .catch(() => undefined);
    if (await shown()) return () => away(ctx);
  }
  const box = await frameBox(frame, ctx.viewport);
  const ancestors = await frame
    .evaluate(
      ([selector, depth]) => {
        const out: Array<{ x: number; y: number; width: number; height: number }> = [];
        let el = document.querySelector(selector)?.parentElement ?? null;
        while (el && el !== document.body && out.length < depth) {
          const r = el.getBoundingClientRect();
          if (r.width >= 2 && r.height >= 2)
            out.push({ x: r.x, y: r.y, width: r.width, height: r.height });
          el = el.parentElement;
        }
        return out;
      },
      [selectorOf(id), REVEAL_DEPTH] as const,
    )
    .catch((): Rect[] => []);
  for (const r of box ? ancestors : []) {
    const p = toPage({ x: r.x + r.width / 2, y: r.y + r.height / 2, width: 0, height: 0 }, box!);
    await ctx.page.mouse.move(p.x, p.y);
    if (await shown()) return () => away(ctx);
  }
  await away(ctx);
  return noop;
}

/** `base` : pseudo-classes gardées sur toutes les captures (lien d'évitement montré seulement au focus). */
type Placed = {
  scope: FrameScope;
  box: FrameBox;
  rect: MarkedRect;
  clip: Rect;
  nodeId: number;
  base: string[];
};

/**
 * Prépare la capture d'un élément : révélé (parent survolé), défilé dans la vue, rectangle et
 * zone de capture en coordonnées de la page. Rend une raison d'échec à la place si besoin.
 * `release` (toujours appelée) annule la révélation.
 */
export async function place(
  ctx: StatesContext,
  { el, frame }: Target,
  margin: number,
): Promise<{ placed: Placed | string; release: () => Promise<unknown> }> {
  const scope = await ctx.scopes.scopeOf(frame);
  const unreveal = await reveal(ctx, scope, frame, el).catch(() => noop);
  const restore: Array<() => Promise<unknown>> = [unreveal];
  const release = async () => {
    for (const undo of restore.splice(0).reverse()) await undo().catch(() => undefined);
  };
  const fail = (reason: string) => ({ placed: reason, release });
  await frame
    .locator(el.proxy ?? selectorOf(el.id))
    .scrollIntoViewIfNeeded({ timeout: 2000 })
    .catch(() => undefined);
  // Input caché (sr-only) : états forcés sur l'input, zone et comparaison prises sur son substitut.
  const measure = () => rectOf(frame, el.id, el.proxy);
  let rect = await measure();
  if (!rect) return fail(NOT_FOUND);
  if (rect.hidden) return fail("hidden (not shown by hovering or focusing a parent)");
  // Voile ou bannière (cookies, tiroir) sur l'élément : masqués le temps de la capture.
  for (let i = 0; i < 3 && rect?.covered; i++) {
    restore.push(await uncover(frame, el.id));
    await settle(frame);
    rect = await measure();
  }
  if (!rect) return fail(NOT_FOUND);
  if (rect.covered) return fail("covered by another element");
  const nodeId = await nodeIdOf(scope, el.id).catch(() => null);
  if (!nodeId) return fail(NOT_FOUND);
  let box = await frameBox(frame, ctx.viewport);
  if (!box) return fail("frame not visible");
  // Iframe couverte dans la page qui la contient (bulle, barre flottante) : intrus masqué aussi.
  const center = toPage(
    { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: 0, height: 0 },
    box,
  );
  restore.push(await uncoverFrames(frame, center, ctx.viewport));
  let clip = clipIn([rect], margin, box, ctx.viewport);
  let base: string[] = [];
  if (!clip) {
    // Hors de la vue jusqu'au focus (lien d'évitement) : focus forcé sur toutes les captures.
    base = ["focus", "focus-visible"];
    await scope.cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: base });
    restore.push(() => scope.cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] }));
    await settle(frame);
    rect = await measure();
    box = await frameBox(frame, ctx.viewport);
    clip = rect && box && clipIn([rect], margin, box, ctx.viewport);
  }
  if (!rect || !box || !clip) return fail("outside the visible area");
  return { placed: { scope, box, rect, clip, nodeId, base }, release };
}

/** États forcés d'un élément (CSS.forcePseudoState) : écrit le repos et les états qui changent le rendu. */
export async function forcedStates(ctx: StatesContext, target: Target): Promise<void> {
  const { page } = ctx;
  const { entry } = target;
  let { placed, release } = await place(ctx, target, MARGIN);
  // Élément remonté par le framework (refetch, HMR) : marqueurs reposés par type, deux essais.
  for (let attempt = 0; attempt < 2 && placed === NOT_FOUND; attempt++) {
    await release();
    await page.waitForTimeout(400 * attempt);
    await ctx.remark();
    ({ placed, release } = await place(ctx, target, MARGIN));
  }
  try {
    if (typeof placed === "string") {
      entry.error = placed;
      return;
    }
    const { scope, clip, nodeId, base } = placed;
    const el = target.el;
    if (base.length) target.entry.states.rest = { note: "shown only on focus" };
    const force = (pseudo: string[]) =>
      scope.cdp.send("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses: [...new Set([...base, ...pseudo])],
      });
    const render = async () => {
      await settle(target.frame);
      await settle(page);
      return shot(page, clip);
    };
    try {
      await force([]);
      const rest = await render();
      writeShot(ctx, entry, "rest", rest, clip);
      for (const { state, pseudo, field } of FORCED) {
        if (el.disabled) break;
        if (!ctx.wants(state)) continue;
        await force(el.isField && field ? field : pseudo);
        const image = await render();
        if (isSameRender(await diffPixels(page, rest, image), ctx.density))
          entry.states[state] = { same: true };
        else writeShot(ctx, entry, state, image, clip);
      }
    } finally {
      await force([]).catch(() => undefined);
    }
  } finally {
    await release();
  }
}

/**
 * Pour chaque iframe qui mène au frame : masque ce qui la couvre au point `point` (coordonnées de
 * la page) dans le document parent. Rend la fonction qui remet tout.
 */
async function uncoverFrames(
  frame: Frame,
  point: { x: number; y: number },
  viewport: Viewport,
): Promise<() => Promise<unknown>> {
  const undo: Array<() => Promise<unknown>> = [];
  for (
    let child = frame, parent = frame.parentFrame();
    parent;
    child = parent, parent = parent.parentFrame()
  ) {
    const box = await frameBox(parent, viewport);
    const owner = box && (await child.frameElement().catch(() => null));
    if (!box || !owner) break;
    const local = { x: (point.x - box.x) / box.scale, y: (point.y - box.y) / box.scale };
    const hidden = await owner
      .evaluate(
        (iframe, [x, y, cover]) => {
          const hit = document.elementFromPoint(x, y);
          if (!hit || hit === iframe || hit.contains(iframe)) return false;
          let top = hit;
          while (
            top.parentElement &&
            top.parentElement !== document.body &&
            !top.parentElement.contains(iframe)
          )
            top = top.parentElement;
          const html = top as HTMLElement;
          html.setAttribute(cover, html.style.visibility);
          html.style.visibility = "hidden";
          return true;
        },
        [local.x, local.y, COVER] as const,
      )
      .catch(() => false)
      .finally(() => owner.dispose().catch(() => undefined));
    if (hidden) undo.push(() => restoreCovers(parent!));
  }
  return async () => {
    for (const fn of undo) await fn();
  };
}

const COVER = "data-atlas-cover";

/** Remet les éléments masqués par `uncover` dans un document. */
const restoreCovers = (doc: Frame) =>
  doc
    .evaluate((cover) => {
      for (const el of document.querySelectorAll<HTMLElement>(`[${cover}]`)) {
        el.style.visibility = el.getAttribute(cover) ?? "";
        el.removeAttribute(cover);
      }
    }, COVER)
    .catch(() => undefined);

/**
 * Masque (visibility: hidden) ce qui couvre le centre de l'élément : le plus haut ancêtre de
 * l'intrus qui ne contient pas l'élément. Rend la fonction qui le remet.
 */
async function uncover(frame: Frame, id: string): Promise<() => Promise<unknown>> {
  const done = await frame
    .evaluate(
      ([selector, cover]) => {
        const el = document.querySelector(selector);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        let hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!hit || el.contains(hit) || hit.contains(el)) return false;
        while (
          hit.parentElement &&
          hit.parentElement !== document.body &&
          !hit.parentElement.contains(el)
        )
          hit = hit.parentElement;
        const html = hit as HTMLElement;
        html.setAttribute(cover, html.style.visibility);
        html.style.visibility = "hidden";
        return true;
      },
      [selectorOf(id), COVER] as const,
    )
    .catch(() => false);
  return done ? () => restoreCovers(frame) : noop;
}

/** Bulle d'aide : vrai survol, capture du déclencheur et de la bulle, puis souris retirée. */
export async function tooltipState(ctx: StatesContext, target: Target): Promise<void> {
  const { page, viewport } = ctx;
  const { entry, el, frame } = target;
  await away(ctx);
  const scope = await ctx.scopes.scopeOf(frame);
  const release = await reveal(ctx, scope, frame, el).catch(() => noop);
  try {
    await markPanels(frame);
    await frame
      .locator(selectorOf(el.id))
      .hover({ timeout: 2000 })
      .catch(() => undefined);
    await page.waitForTimeout(150);
    const panels = await newPanels(frame);
    await clearPanelMarks(frame);
    const rect = await rectOf(frame, el.id);
    const box = await frameBox(frame, viewport);
    const clip =
      rect && box && panels.length ? clipIn([rect, ...panels], MARGIN, box, viewport) : null;
    if (clip) writeShot(ctx, entry, "tooltip", await shot(page, clip), clip);
  } finally {
    await release();
    await away(ctx);
  }
}

/** Premier item du menu ouvert : survol, appuyé, focus, capturés avec le panneau entier. */
async function openItemStates(
  ctx: StatesContext,
  { el, entry, frame }: Target,
  box: FrameBox,
  clip: Rect,
): Promise<void> {
  const { page } = ctx;
  const scope = await ctx.scopes.scopeOf(frame);
  const id = `item-${el.id}`;
  const center = await markFirstItem(frame, id).catch(() => null);
  const nodeId = center && (await nodeIdOf(scope, id).catch(() => null));
  if (!center || !nodeId) return;
  const force = (pseudo: string[]) =>
    scope.cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: pseudo });
  const capture = async (state: StateKey) => {
    await settle(frame);
    await settle(page);
    writeShot(ctx, entry, state, await shot(page, clip), clip);
  };
  const point = toPage({ ...center, width: 0, height: 0 }, box);
  await page.mouse.move(point.x, point.y);
  await capture("open-hover");
  await force(["hover", "active"]);
  await capture("open-active");
  await force([]);
  await away(ctx);
  await frame
    .locator(selectorOf(id))
    .focus({ timeout: 1000 })
    .catch(() => undefined);
  await force(["focus", "focus-visible"]);
  await capture("open-focus");
  await force([]).catch(() => undefined);
}

/**
 * Items du menu ouvert par `target` : chacun devient un élément de states.json (repos, survol,
 * focus, appuyé forcés, menu laissé ouvert). Rend les items qui ouvrent un sous-menu.
 */
async function menuItems(ctx: StatesContext, target: Target, depth: number): Promise<Target[]> {
  const { frame } = target;
  const prefix = `${target.el.id}-m${depth}-`;
  // Variantes (type déjà vu) : pas d'états forcés à refaire.
  const found = (await ctx.collect(frame, ITEM_ATTR)).filter((f) => !f.variant);
  const kept = new Set(await adoptPanelItems(frame, ITEM_ATTR, prefix, selectorOf(target.el.id)));
  // Pas de remarquage pendant que le menu est ouvert : il effacerait les marqueurs des items.
  const inMenu: StatesContext = { ...ctx, remark: noop };
  const subs: Target[] = [];
  for (const found1 of found.filter((f) => kept.has(f.id))) {
    const el = { ...found1, id: prefix + found1.id };
    // Menus seuls demandés : un item ne compte que s'il ouvre un sous-menu.
    if (!el.openable && !forcedKeys(ctx.wants).length) continue;
    const entry = ctx.register(el, frame);
    if (!entry) continue;
    const item = { entry, el, frame };
    await forcedStates(inMenu, item).catch((error: Error) => {
      entry.error = firstLine(error);
    });
    if (el.openable && depth < SUBMENU_DEPTH) subs.push(item);
  }
  return subs;
}

const sameRect = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < 1 &&
  Math.abs(a.y - b.y) < 1 &&
  Math.abs(a.width - b.width) < 1 &&
  Math.abs(a.height - b.height) < 1;

/** Sous-menu : clic sur l'item déclencheur, capture de l'item et du sous-menu, puis ses items. */
async function subMenu(
  ctx: StatesContext,
  target: Target,
  depth: number,
  pageUrl: string,
): Promise<void> {
  const { page, viewport } = ctx;
  const { entry, el, frame } = target;
  const before = await newPanels(frame).catch((): Rect[] => []);
  const failed = await frame
    .locator(selectorOf(el.id))
    .click({ timeout: 2000 })
    .then(() => "")
    .catch(firstLine);
  if (failed) {
    entry.states.open = { note: `click failed (${failed})` };
    return;
  }
  await page.waitForTimeout(300);
  if (navigated(page, pageUrl, target)) {
    entry.states.open = { note: "navigated away, skipped" };
    return;
  }
  const panels = (await newPanels(frame)).filter((p) => !before.some((b) => sameRect(b, p)));
  const rect = await rectOf(frame, el.id);
  const box = await frameBox(frame, viewport);
  const clip =
    box && panels.length
      ? clipIn([...(rect ? [rect] : []), ...panels], PANEL_MARGIN, box, viewport)
      : null;
  if (!clip) {
    entry.states.open = { note: "no submenu found" };
    return;
  }
  writeShot(ctx, entry, "open", await shot(page, clip), clip);
  await menuItems(ctx, target, depth);
}

/** Clic qui a quitté la page ou rechargé le frame de l'élément. */
export const navigated = (
  page: Page,
  pageUrl: string,
  { frame }: Pick<Target, "frame">,
  frameUrl?: string,
) =>
  page.url().split("#")[0] !== pageUrl.split("#")[0] ||
  frame.isDetached() ||
  (frameUrl !== undefined && frame.url().split("#")[0] !== frameUrl.split("#")[0]);

/**
 * État ouvert : clic réel sur le déclencheur (jamais submit, jamais une action destructive),
 * capture du menu, de chacun de ses items et des sous-menus, Échap. Rend false si la page n'est
 * pas revenue à son état d'origine (à recharger).
 */
export async function openState(ctx: StatesContext, target: Target): Promise<boolean> {
  const { page, viewport } = ctx;
  const { entry, el, frame } = target;
  const pageUrl = page.url();
  const frameUrl = frame.url();
  const locator = frame.locator(selectorOf(el.id));
  const scope = await ctx.scopes.scopeOf(frame);
  // Déclencheur montré au survol de son parent : forçage gardé jusqu'à la fermeture du menu.
  const release = await reveal(ctx, scope, frame, el).catch(() => noop);
  try {
    await locator.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => undefined);
    await markPanels(frame);
    const failed = await locator
      .click({ timeout: 3000 })
      .then(() => "")
      .catch(firstLine);
    if (failed) {
      await clearPanelMarks(frame);
      entry.states.open = { note: `click failed (${failed})` };
      return true;
    }
    await page.waitForTimeout(300);
    if (navigated(page, pageUrl, target, frameUrl)) {
      entry.states.open = { note: "navigated away, skipped" };
      return false;
    }
    const panels = await newPanels(frame);
    const rect = await rectOf(frame, el.id);
    const box = await frameBox(frame, viewport);
    const clip =
      box && panels.length
        ? clipIn([...(rect ? [rect] : []), ...panels], PANEL_MARGIN, box, viewport)
        : { x: 0, y: 0, ...viewport };
    if (clip) {
      writeShot(ctx, entry, "open", await shot(page, clip), clip);
      if (!panels.length || !box)
        entry.states.open = { ...entry.states.open, note: "no panel found, full viewport" };
      else {
        // Items d'abord (rendu forcé, sans souris), puis le premier item à la souris, puis les sous-menus.
        const subs = await menuItems(ctx, target, 0).catch((): Target[] => []);
        await openItemStates(ctx, target, box, clip).catch(() => undefined);
        for (const sub of subs) {
          await subMenu(ctx, sub, 1, pageUrl).catch((error: Error) => {
            sub.entry.states.open ??= { note: `error: ${firstLine(error)}` };
          });
          if (navigated(page, pageUrl, target, frameUrl)) return false;
        }
      }
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    let expanded = await locator.getAttribute("aria-expanded", { timeout: 1000 }).catch(() => null);
    // Bascule sans menu (section repliable) : second clic pour revenir à l'état d'origine.
    if (expanded === "true" && !el.popup) {
      await locator.click({ timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(200);
      expanded = await locator.getAttribute("aria-expanded", { timeout: 1000 }).catch(() => null);
    }
    const left = await newPanels(frame).catch(() => [{ x: 0, y: 0, width: 1, height: 1 }]);
    await clearPanelMarks(frame);
    return expanded !== "true" && left.length === 0;
  } finally {
    await release();
  }
}
