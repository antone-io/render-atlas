import type { Frame, Page, Route } from "playwright";

import type { StatesItem } from "../../report/states-types.js";
import {
  adoptInside,
  hoverPoint,
  scanAppeared,
  waitQuiet,
  type AppearScan,
  type Appeared,
} from "./appear.js";
import type { Collected } from "./collect.js";
import { ATTR, diffPixels, frameBox, rectOf, selectorOf, settle } from "./dom.js";
import {
  away,
  clipIn,
  firstLine,
  forcedKeys,
  forcedStates,
  ITEM_ATTR,
  MARGIN,
  navigated,
  noop,
  PANEL_MARGIN,
  place,
  reveal,
  shot,
  writeShot,
  type StatesContext,
  type Target,
} from "./interact.js";
import { isSameRender } from "./store.js";

/** Silence du DOM attendu après une action, puis attente maximale (bulle placée en JS à chaque image). */
const QUIET_MS = 200;
const SETTLE_MAX_MS = 1200;

type ShownBy = NonNullable<StatesItem["shownBy"]>;

export const scan = (
  ctx: StatesContext,
  frame: Frame,
  mode: "snapshot" | "scan",
  trigger: string,
  prefix: string,
) =>
  frame
    .evaluate(scanAppeared, {
      mode,
      attr: ATTR,
      prefix,
      trigger,
      ignore: ctx.ignore,
      componentAttribute: ctx.componentAttribute,
    })
    .catch((): AppearScan => ({ roots: [], changed: true, removed: 0 }));

export const quiet = (frame: Frame) =>
  frame.evaluate(waitQuiet, [QUIET_MS, SETTLE_MAX_MS] as const).catch(() => undefined);

// Stockage du document : un clic qui l'écrit (thème, bandeau fermé) est annulé, puis la page rechargée.
export const readStorage = (frame: Frame) =>
  frame
    .evaluate(() =>
      JSON.stringify(
        [localStorage, sessionStorage].map((s) =>
          Object.entries(s).sort(([a], [b]) => a.localeCompare(b)),
        ),
      ),
    )
    .catch(() => "");
export const writeStorage = (frame: Frame, saved: string) =>
  frame
    .evaluate((saved) => {
      const [local, session] = JSON.parse(saved) as Array<Array<[string, string]>>;
      for (const [store, entries] of [
        [localStorage, local],
        [sessionStorage, session],
      ] as const) {
        store.clear();
        for (const [key, value] of entries ?? []) store.setItem(key, value);
      }
    }, saved)
    .catch(() => undefined);

/**
 * Éléments interactifs du contenu apparu `root` : chacun devient un élément de states.json (états
 * forcés, contenu laissé ouvert : la souris reste sur le déclencheur).
 */
async function insideItems(
  ctx: StatesContext,
  root: Appeared,
  frame: Frame,
  shownBy: ShownBy,
): Promise<void> {
  if (!forcedKeys(ctx.wants).length) return;
  const prefix = `${root.id}-i`;
  const found = (await ctx.collect(frame, ITEM_ATTR).catch((): Collected[] => [])).filter(
    (f) => !f.variant,
  );
  const kept = new Set(
    await frame
      .evaluate(adoptInside, [ITEM_ATTR, ATTR, selectorOf(root.id), prefix] as const)
      .catch((): string[] => []),
  );
  // Pas de remarquage pendant que le contenu est montré : il effacerait les marqueurs.
  const inside: StatesContext = { ...ctx, remark: noop };
  for (const item of found.filter((f) => kept.has(f.id))) {
    const el = { ...item, id: prefix + item.id };
    const entry = ctx.register(el, frame);
    if (!entry) continue;
    entry.shownBy = shownBy;
    await forcedStates(inside, { entry, el, frame }).catch((error: Error) => {
      entry.error = firstLine(error);
    });
  }
}

/**
 * Capture du déclencheur avec le contenu apparu (`tooltip` au survol, `open` au clic), puis de
 * chaque contenu apparu comme élément à part, une fois par type, et de ses éléments interactifs.
 * `variant` : déclencheur d'un type déjà capturé, pas de capture à son nom ; le contenu compte
 * avec son texte (deux modales du même composant, contenus différents).
 */
async function captureAppeared(
  ctx: StatesContext,
  target: Target,
  roots: Appeared[],
  action: ShownBy["action"],
  variant = false,
) {
  const { page, viewport } = ctx;
  const { entry, el, frame } = target;
  const box = await frameBox(frame, viewport);
  if (!box) return;
  const rect = await rectOf(frame, el.id);
  const clip = clipIn(
    [...(rect && !rect.hidden ? [rect] : []), ...roots.map((r) => r.rect)],
    PANEL_MARGIN,
    box,
    viewport,
  );
  if (clip && !variant)
    writeShot(ctx, entry, action === "hover" ? "tooltip" : "open", await shot(page, clip), clip);
  const shownBy: ShownBy = { trigger: el.label, text: el.text, action };
  for (const root of roots) {
    const found: Collected = {
      id: root.id,
      key: variant ? `${root.key}|${root.text.toLowerCase()}` : root.key,
      label: root.label,
      component: root.component,
      // Voile sans texte (fond d'une modale) : nommé d'après son déclencheur.
      text: root.text || el.text,
      isField: false,
      disabled: false,
      openable: false,
      popup: false,
      tooltip: false,
      occurrences: 1,
    };
    // Même type déjà capturé (bulle d'une autre épingle) : noté seulement.
    const item = ctx.register(found, frame);
    if (!item) continue;
    item.shownBy = shownBy;
    const own = clipIn([root.rect], MARGIN, box, viewport);
    if (own) writeShot(ctx, item, "rest", await shot(page, own), own);
    await insideItems(ctx, root, frame, shownBy);
  }
}

/**
 * Remet la page : souris dehors (et Échap après un clic, ou si le contenu reste), puis compare au
 * relevé. Rend false si la page n'est pas revenue à son état d'origine (à recharger).
 */
export async function settleBack(
  ctx: StatesContext,
  frame: Frame,
  trigger: string,
  prefix: string,
  clicked: boolean,
) {
  await away(ctx);
  if (clicked) await ctx.page.keyboard.press("Escape");
  await quiet(frame);
  let back = await scan(ctx, frame, "scan", trigger, `${prefix}b`);
  if (back.changed && !clicked) {
    await ctx.page.keyboard.press("Escape");
    await quiet(frame);
    back = await scan(ctx, frame, "scan", trigger, `${prefix}b`);
  }
  return !back.changed;
}

/**
 * Contenu montré en JS par un élément : vrai survol ; si rien n'apparaît, vrai clic (élément
 * `probeClick` seulement, garde d'écriture posée par l'appelant). Les éléments apparus sont repérés
 * par différence avec le relevé fait avant l'action. Rend false si la page est à recharger.
 * `variant` : déclencheur d'un type déjà vu (texte différent) : clic direct, sans survol, aussi
 * pour un déclencheur de menu (`openable`).
 */
export async function probeState(
  ctx: StatesContext,
  target: Target,
  variant = false,
): Promise<boolean> {
  const { page } = ctx;
  const { el, entry, frame } = target;
  const trigger = selectorOf(el.id);
  const prefix = `${el.id}-a`;
  const locator = frame.locator(trigger).first();
  await away(ctx);
  const scope = await ctx.scopes.scopeOf(frame);
  const release = await reveal(ctx, scope, frame, el).catch(() => noop);
  try {
    await locator.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => undefined);
    await scan(ctx, frame, "snapshot", trigger, prefix);
    const position = (await frame.evaluate(hoverPoint, trigger).catch(() => null)) ?? undefined;
    const hovered =
      !variant &&
      (await locator
        .hover({ timeout: 1500, position })
        .then(() => true)
        .catch(() => false));
    if (hovered) {
      await quiet(frame);
      const found = await scan(ctx, frame, "scan", trigger, prefix);
      if (found.roots.length) {
        // Pas demandée : la bulle dit quand même que le clic n'a rien à montrer de plus.
        if (ctx.wants("tooltip")) await captureAppeared(ctx, target, found.roots, "hover");
        return await settleBack(ctx, frame, trigger, prefix, false);
      }
    }
    await away(ctx);
    if (!ctx.wants("open")) return true;
    if (!el.probeClick && !(variant && el.openable)) return true;
    const pageUrl = page.url();
    const frameUrl = frame.url();
    const storage = await readStorage(frame);
    // Fenêtre ouverte par le clic (window.open) : fermée.
    const popups: Page[] = [];
    const onPopup = (popup: Page) => popups.push(popup);
    page.on("popup", onPopup);
    try {
      const failed = await locator
        .click({ timeout: 2000 })
        .then(() => "")
        .catch(firstLine);
      if (failed) return true;
      await page.waitForTimeout(100);
      if (navigated(page, pageUrl, target, frameUrl)) return false;
      await quiet(frame);
      if (navigated(page, pageUrl, target, frameUrl)) return false;
      const found = await scan(ctx, frame, "scan", trigger, prefix);
      if (found.roots.length) await captureAppeared(ctx, target, found.roots, "click", variant);
      else if (found.changed) entry.states.open ??= { note: "page changed, nothing opened" };
      let clean = await settleBack(ctx, frame, trigger, prefix, true);
      if ((await readStorage(frame)) !== storage) {
        await writeStorage(frame, storage);
        clean = false;
      }
      return clean && !navigated(page, pageUrl, target, frameUrl);
    } finally {
      page.off("popup", onPopup);
      for (const popup of popups) await popup.close().catch(() => undefined);
    }
  } finally {
    await release();
  }
}

/** Temps laissé à la page pour montrer la case cochée (état géré en JS). */
const CHECK_TRIES = 10;
const CHECK_WAIT_MS = 100;
/** Essais avec les écritures retenues : après, une case qui attend la réponse peut l'avoir. */
const HELD_TRIES = 4;

/**
 * Retient les écritures de la page, avant la garde et les réponses simulées. Un interrupteur
 * optimiste reste coché le temps de l'image : refusée tout de suite, l'écriture le remettrait.
 */
async function holdWrites(page: Page): Promise<() => Promise<void>> {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  const hold = async (route: Route) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(route.request().method())) await held;
    await route.fallback().catch(() => undefined);
  };
  await page.route("**/*", hold);
  return async () => {
    letGo();
    await page.unroute("**/*", hold).catch(() => undefined);
  };
}

/**
 * Case, radio ou interrupteur, après un clic (garde d'écriture posée par l'appelant). Le clic est
 * fait dans le DOM : il atteint un input caché et ne montre ni survol ni focus. Un second clic
 * remet la page. Rend false si elle est à recharger.
 */
export async function checkedState(ctx: StatesContext, target: Target): Promise<boolean> {
  const { page, viewport } = ctx;
  const { el, entry, frame } = target;
  const trigger = selectorOf(el.id);
  const prefix = `${el.id}-c`;
  const locator = frame.locator(trigger).first();
  const wait = { timeout: 1000 };
  const read = () =>
    locator.evaluate(
      (node) => ({
        on:
          node instanceof HTMLInputElement
            ? node.checked
            : node.getAttribute("aria-checked") === "true",
        radio:
          (node instanceof HTMLInputElement && node.type === "radio") ||
          node.getAttribute("role") === "radio",
      }),
      undefined,
      wait,
    );
  /** Clic, puis attente du changement. Rend false s'il n'arrive pas. */
  const press = async (expected: boolean, release: () => Promise<void> = noop) => {
    await locator.evaluate((node) => (node as HTMLElement).click(), undefined, wait);
    for (let i = 0; i < CHECK_TRIES; i++) {
      if (i === HELD_TRIES) await release();
      if ((await read()).on === expected) return true;
      await page.waitForTimeout(CHECK_WAIT_MS);
    }
    return false;
  };
  const { placed, release } = await place(ctx, target, MARGIN);
  try {
    if (typeof placed === "string") return true;
    const before = await read();
    // Radio déjà choisie : un clic ne la retire pas.
    if (before.radio && before.on) return true;
    const pageUrl = page.url();
    const frameUrl = frame.url();
    const storage = await readStorage(frame);
    const rest = await shot(page, placed.clip);
    await scan(ctx, frame, "snapshot", trigger, prefix);
    const answer = await holdWrites(page);
    try {
      const pressed = await press(!before.on, answer).catch((error: Error) => {
        if (!navigated(page, pageUrl, target, frameUrl)) throw error;
        return false;
      });
      if (navigated(page, pageUrl, target, frameUrl)) {
        entry.states.checked = { note: "navigated away, skipped" };
        return false;
      }
      if (pressed) {
        await settle(frame);
        const rect = await rectOf(frame, el.id, el.proxy);
        const box = await frameBox(frame, viewport);
        const clip = rect && box && clipIn([rect], MARGIN, box, viewport);
        if (clip) {
          const image = await shot(page, clip);
          const sized = clip.width === placed.clip.width && clip.height === placed.clip.height;
          if (sized && isSameRender(await diffPixels(page, rest, image), ctx.density))
            entry.states.checked = { same: true };
          else {
            if (before.on)
              entry.states.checked = { note: "Shown unchecked: it is checked at rest" };
            writeShot(ctx, entry, "checked", image, clip);
          }
        }
      } else entry.states.checked = { note: "the click did not change it" };
    } finally {
      await answer();
    }
    await quiet(frame);
    // Une radio ne se décoche pas : page rechargée.
    if ((await read()).on !== before.on && (before.radio || !(await press(before.on))))
      return false;
    const clean = await settleBack(ctx, frame, trigger, prefix, false);
    if ((await readStorage(frame)) !== storage) {
      await writeStorage(frame, storage);
      return false;
    }
    return clean && !navigated(page, pageUrl, target, frameUrl);
  } finally {
    await release();
  }
}
