/**
 * Cases cachées derrière un mode : elles sont dans la page, mais un bouton doit d'abord les montrer
 * (« Sélectionner » d'un tableau). La variante `checked` cherche ce bouton par essai : un vrai clic
 * sur les seuls éléments déjà permis à l'exploration (`probeClick`, `openable`), garde d'écriture
 * posée par l'appelant. Celui qui rend une case visible est gardé.
 */
import type { Frame, Page } from "playwright";

import type { Collected } from "./collect.js";
import { ATTR, selectorOf } from "./dom.js";
import { away, navigated, type StatesContext } from "./interact.js";
import { quiet, readStorage, scan, settleBack, writeStorage } from "./probe.js";

export const TOGGLES =
  "input[type=checkbox], input[type=radio], [role=checkbox], [role=switch], [role=radio]";

const MARK = `${ATTR}-mode`;

/** Boutons essayés par page, au plus : chaque essai peut coûter un rechargement. */
export const MODE_TRIES = 12;

/** Libellés courants d'un mode : essayés d'abord. Les autres boutons suivent. */
const LIKELY_RE = /s[ée]lect|choisir|choose|[ée]dit|modifi|manage|g[ée]rer/i;

type HiddenArgs = { selector: string; mark: string; dangerSource: string; ignore: string[] };

/**
 * Marque les cases cachées par un parent (ou par leur propre style, pour un rôle ARIA) et rend leur
 * nombre. Un input natif caché seul est le cas courant d'une case dessinée en CSS : son parent dit
 * si elle se voit. Tourne dans la page.
 */
function markHidden({ selector, mark, dangerSource, ignore }: HiddenArgs): number {
  const danger = new RegExp(dangerSource, "i");
  for (const old of document.querySelectorAll(`[${mark}]`)) old.removeAttribute(mark);
  const ignored = (el: Element) =>
    ignore.some((one) => {
      try {
        return Boolean(el.closest(one));
      } catch {
        // Sélecteur de la config invalide.
        return false;
      }
    });
  let count = 0;
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const labels = [...((el as HTMLInputElement).labels ?? [])];
    const name = [el.getAttribute("aria-label"), ...labels.map((l) => l.textContent)].join(" ");
    if (el.matches(":disabled, [aria-disabled=true]") || danger.test(name) || ignored(el)) continue;
    const drawn =
      el.tagName === "INPUT" && (labels.length > 0 || getComputedStyle(el).display !== "none");
    const host = drawn ? el.parentElement : el;
    if (!host) continue;
    const visible =
      host.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      !host.closest("[aria-hidden=true], [inert]");
    if (visible) continue;
    host.setAttribute(mark, "");
    count++;
  }
  return count;
}

/** Une case marquée se voit-elle maintenant, transition finie ? Tourne dans la page. */
function anyShown(mark: string): boolean {
  return [...document.querySelectorAll(`[${mark}]`)].some((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || el.closest("[aria-hidden=true], [inert]")) return false;
    if (!el.checkVisibility({ visibilityProperty: true })) return false;
    let opacity = 1;
    for (let p: Element | null = el; p; p = p.parentElement)
      opacity *= Number(getComputedStyle(p).opacity);
    return opacity > 0.95;
  });
}

/** Nombre de cases cachées derrière un mode ; elles restent marquées pour `enterMode`. */
export const hiddenToggles = (
  on: Page | Frame,
  args: Pick<HiddenArgs, "dangerSource" | "ignore">,
): Promise<number> => on.evaluate(markHidden, { ...args, selector: TOGGLES, mark: MARK });

/** Boutons à essayer : libellé probable d'abord, puis les vrais boutons, menus et zones cliquables. */
export function modeOpeners<T extends { el: Collected }>(found: T[]): T[] {
  const rank = ({ el }: T) =>
    LIKELY_RE.test(el.text) ? 0 : el.clickable ? 3 : el.openable ? 2 : 1;
  return found
    .filter(({ el }) => (el.probeClick || el.openable) && !el.isField && !el.reveal)
    .sort((a, b) => rank(a) - rank(b));
}

/** Durée laissée à l'apparition des cases (fondu du mode). */
const SHOW_TRIES = 5;
const SHOW_WAIT_MS = 100;

/**
 * Clique `el`. `shown` : une case cachée se voit, la page est laissée dans ce mode. `same` : rien,
 * page remise. `dirty` : rien, page à recharger.
 */
export async function enterMode(
  ctx: StatesContext,
  { el, frame }: { el: Collected; frame: Frame },
): Promise<"shown" | "same" | "dirty"> {
  const { page } = ctx;
  const trigger = selectorOf(el.id);
  const prefix = `${el.id}-m`;
  await away(ctx);
  const pageUrl = page.url();
  const frameUrl = frame.url();
  const storage = await readStorage(frame);
  await scan(ctx, frame, "snapshot", trigger, prefix);
  // Fenêtre ouverte par le clic (window.open) : fermée.
  const popups: Page[] = [];
  const onPopup = (popup: Page) => popups.push(popup);
  page.on("popup", onPopup);
  try {
    const clicked = await frame
      .locator(trigger)
      .first()
      .click({ timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    if (!clicked) return "same";
    await quiet(frame);
    // Avant l'adresse : un mode peut l'écrire (`?select=1`) sans quitter la page.
    for (let i = 0; i < SHOW_TRIES; i++) {
      if (await frame.evaluate(anyShown, MARK).catch(() => false)) {
        await away(ctx);
        return "shown";
      }
      await page.waitForTimeout(SHOW_WAIT_MS);
    }
    if (navigated(page, pageUrl, { frame }, frameUrl)) return "dirty";
    const clean = await settleBack(ctx, frame, trigger, prefix, true);
    if ((await readStorage(frame)) !== storage) {
      await writeStorage(frame, storage);
      return "dirty";
    }
    return clean && !navigated(page, pageUrl, { frame }, frameUrl) ? "same" : "dirty";
  } finally {
    page.off("popup", onPopup);
    for (const popup of popups) await popup.close().catch(() => undefined);
  }
}
