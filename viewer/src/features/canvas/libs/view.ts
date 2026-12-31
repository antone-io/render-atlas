/**
 * Vue du canevas : zoom, déplacement, cadrage, mini-carte et recherche.
 * Fonctions pures (pas de DOM) : le composant applique le résultat en une transformation.
 */
import type { CanvasItem, CanvasLabel, Rect } from "./layout.js";

/** x, y : décalage du monde en px d'écran ; z : zoom. */
export type View = { x: number; y: number; z: number };
export type Area = { w: number; h: number };

/** Assez bas pour voir d'un coup un rapport de milliers de captures. */
export const MIN_Z = 0.001;
export const MAX_Z = 8;

export function clampZoom(z: number): number {
  return Math.min(MAX_Z, Math.max(MIN_Z, z));
}

/** Zoom de facteur `f` autour du point d'écran (cx, cy) : ce point reste sous le pointeur. */
export function zoomAt(view: View, f: number, cx: number, cy: number): View {
  const z = clampZoom(view.z * f);
  const k = z / view.z;
  return { x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k, z };
}

/** Vue qui cadre `b` au centre de la zone, avec une marge `pad` et un zoom max. */
export function targetFor(b: Rect, area: Area, pad: number, maxZ = MAX_Z): View {
  const fit = Math.min(
    (area.w - 2 * pad) / Math.max(1, b.w),
    (area.h - 2 * pad) / Math.max(1, b.h),
  );
  const z = Math.min(maxZ, clampZoom(fit));
  return { z, x: area.w / 2 - (b.x + b.w / 2) * z, y: area.h / 2 - (b.y + b.h / 2) * z };
}

/** Zoom à 100 % en gardant le centre de la zone au même point du monde. */
export function zoomReset(view: View, area: Area): View {
  return zoomAt(view, 1 / view.z, area.w / 2, area.h / 2);
}

/** Étape d'une animation de `from` à `to` (p entre 0 et 1) : zoom interpolé en log, centre suivi. */
export function interpolate(from: View, to: View, area: Area, p: number): View {
  const ax = area.w / 2;
  const ay = area.h / 2;
  const s = { px: (ax - from.x) / from.z, py: (ay - from.y) / from.z, lz: Math.log(from.z) };
  const e = { px: (ax - to.x) / to.z, py: (ay - to.y) / to.z, lz: Math.log(to.z) };
  const z = Math.exp(s.lz + (e.lz - s.lz) * p);
  return { z, x: ax - (s.px + (e.px - s.px) * p) * z, y: ay - (s.py + (e.py - s.py) * p) * z };
}

export const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);

/**
 * Classes de niveau de zoom du monde : les petits libellés disparaissent en zoom arrière, avant
 * de déborder sur la capture du dessus. Les pixels restent nets en zoom avant.
 */
export function zoomClasses(z: number): Record<"zs" | "zr" | "zh" | "zv" | "zt" | "px", boolean> {
  return { zs: z < 0.45, zr: z < 0.28, zh: z < 0.16, zv: z < 0.12, zt: z < 0.06, px: z >= 2 };
}

/** Indices des captures qui contiennent tous les mots cherchés (« projects mobile », sans casse). */
export function searchItems(items: Pick<CanvasItem, "search">[], query: string): number[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return items.flatMap((it, i) => {
    const text = it.search.toLowerCase();
    return words.every((w) => text.includes(w)) ? [i] : [];
  });
}

/** Zone visible, en coordonnées du monde. */
export function visibleRect(view: View, area: Area): Rect {
  return { x: -view.x / view.z, y: -view.y / view.z, w: area.w / view.z, h: area.h / view.z };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Partie du monde montée dans la page, et zoom pour lequel elle a été calculée. */
export type Cull = Rect & { z: number };

/** Marge autour de la zone visible, en part de sa taille. */
const CULL_MARGIN = 0.3;
const CULL_ZOOM = 1.3;

/**
 * Un rapport peut avoir des dizaines de milliers de captures : seules celles proches de la vue
 * sont montées. Rend `prev` tant qu'elle suffit : le déplacement ne relance presque aucun rendu.
 */
export function nextCull(prev: Cull | null, view: View, area: Area): Cull {
  const v = visibleRect(view, area);
  const inside =
    prev !== null &&
    v.x >= prev.x &&
    v.y >= prev.y &&
    v.x + v.w <= prev.x + prev.w &&
    v.y + v.h <= prev.y + prev.h;
  if (inside && view.z < prev.z * CULL_ZOOM && view.z > prev.z / CULL_ZOOM) return prev;
  const mx = v.w * CULL_MARGIN;
  const my = v.h * CULL_MARGIN;
  return { x: v.x - mx, y: v.y - my, w: v.w + 2 * mx, h: v.h + 2 * my, z: view.z };
}

/** Taille d'écran (px, plus grand côté) sous laquelle une capture reste une silhouette, sans image. */
export const MIN_SHOWN = 10;

/** Capture à monter : près de la vue, et assez grande pour être lue. */
export function isShown(item: Pick<CanvasItem, "x" | "y" | "w" | "h">, cull: Cull): boolean {
  return Math.max(item.w, item.h) * cull.z >= MIN_SHOWN && overlaps(item, cull);
}

/** Taille d'une vignette, en part de la taille CSS de la capture. */
export const THUMB_SCALE = 0.4;
/** Sous cette surface (px CSS), l'image entière est déjà légère : pas de vignette. */
const MIN_THUMB_AREA = 200_000;

/**
 * Une vignette suffit pour cette capture ; `z` : zoom de `Cull`, que la vue peut dépasser de
 * `CULL_ZOOM` avant le prochain rendu. Jamais agrandie : l'image reste nette.
 */
export function usesThumb(item: Pick<CanvasItem, "w" | "h">, z: number, dpr: number): boolean {
  return z * CULL_ZOOM * dpr <= THUMB_SCALE && item.w * item.h >= MIN_THUMB_AREA;
}

/** Badge d'une image : avec son texte, ou son icône seule. */
export type BadgeSize = "full" | "icon";

/** Taille du badge selon la place à l'écran ; null : pas la place, le filtre « Outdated » la montre. */
export function badgeSize(item: Pick<CanvasItem, "w" | "h">, z: number): BadgeSize | null {
  const [w, h] = [item.w * z, item.h * z];
  if (w >= 130 && h >= 60) return "full";
  return w >= 26 && h >= 16 ? "icon" : null;
}

/** Distance entre deux passages du reflet, en px d'écran : la même à tout zoom. */
const SHIMMER_PERIOD = 700;
/** Pente des bandes de `shimmer.module.css` (105deg) : décalage à gauche par px de hauteur. */
const SHIMMER_SLANT = Math.tan(Math.PI / 12);

/**
 * Calque du reflet, un seul pour toutes les images en attente : il couvre la partie montée. Son
 * bord gauche tombe sur un multiple de `period` : le reflet ne saute pas quand cette partie change.
 */
export function shimmerBox(cull: Cull): Rect & { period: number } {
  const period = SHIMMER_PERIOD / cull.z;
  const lean = cull.y * SHIMMER_SLANT;
  const x = Math.floor((cull.x + lean) / period) * period - lean;
  return { x, y: cull.y, w: cull.x + cull.w - x, h: cull.h, period };
}

/** Place de la case à cocher : dans l'image, ou à cheval sur son coin. */
export type CheckPlace = "inside" | "corner";

/**
 * Où poser la case ; null : elle prendrait presque toute l'image, et le clic simple n'aurait plus
 * de place. Maj + clic marche à toute taille.
 */
export function checkPlace(item: Pick<CanvasItem, "w" | "h">, z: number): CheckPlace | null {
  const [w, h] = [item.w * z, item.h * z];
  if (w >= 130 && h >= 60) return "inside";
  return w >= 40 && h >= 24 ? "corner" : null;
}

/**
 * Libellé caché par `zoomClasses` jusqu'au prochain rendu : pas monté. Un rapport avec états en a
 * des centaines, et chaque élément monté coûte à chaque pas de zoom.
 */
export function isLabelHidden(kind: CanvasLabel["kind"], cullZ: number): boolean {
  return kind !== "g" && zoomClasses(cullZ * CULL_ZOOM)[`z${kind}`];
}

/** Point du monde sous un point du canevas (px d'écran, depuis son coin). */
export function worldPoint(view: View, x: number, y: number): { x: number; y: number } {
  return { x: (x - view.x) / view.z, y: (y - view.y) / view.z };
}

/** Cadre d'une capture dans la fenêtre, pour un canevas posé en (left, top). */
export function onScreen(item: Rect, view: View, left: number, top: number): Rect {
  const { x, y, z } = view;
  return { x: left + x + item.x * z, y: top + y + item.y * z, w: item.w * z, h: item.h * z };
}

/** Capture sous un point du monde ; -1 dans le vide. */
export function itemAt(items: Rect[], x: number, y: number): number {
  return items.findIndex((it) => x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h);
}

/** Place gardée au-dessus d'un libellé, en px d'écran : il monte depuis son point d'ancrage. */
export const LABEL_HEIGHT = 30;

/** Section sous un point du monde, son titre compris : il est au-dessus d'elle. */
export function sectionAt<T extends Rect>(
  sections: readonly T[],
  x: number,
  y: number,
  z: number,
): T | undefined {
  // Même règle que les libellés : taille d'écran constante en zoom arrière.
  const up = LABEL_HEIGHT / Math.min(z, 1);
  return sections.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y - up && y <= s.y + s.h);
}

/** Capture la plus proche du centre de la zone : repère qui ne doit pas bouger à l'écran. */
export function nearestItem<T extends Rect>(items: T[], rect: Rect): T | undefined {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  let best: T | undefined;
  let min = Infinity;
  for (const it of items) {
    const dx = Math.max(it.x - cx, 0, cx - it.x - it.w);
    const dy = Math.max(it.y - cy, 0, cy - it.y - it.h);
    const d = dx * dx + dy * dy;
    if (d < min) [min, best] = [d, it];
  }
  return best;
}

/** Mini-carte : échelle pour tenir dans `max`, et taille finale (au moins 40 × 30). */
export function miniScale(bounds: Rect, max: Area = { w: 220, h: 150 }) {
  const k = Math.min(max.w / Math.max(1, bounds.w), max.h / Math.max(1, bounds.h));
  return {
    k,
    w: Math.max(40, Math.round(bounds.w * k)),
    h: Math.max(30, Math.round(bounds.h * k)),
  };
}

/** Rectangle de la zone visible, en coordonnées de la mini-carte. */
export function miniViewport(view: View, area: Area, bounds: Rect, k: number): Rect {
  return {
    x: (-view.x / view.z - bounds.x) * k,
    y: (-view.y / view.z - bounds.y) * k,
    w: (area.w / view.z) * k,
    h: (area.h / view.z) * k,
  };
}

/** Vue qui centre le point de la mini-carte (mx, my) en gardant le zoom. */
export function centerOnMini(
  view: View,
  area: Area,
  bounds: Rect,
  k: number,
  mx: number,
  my: number,
): View {
  const wx = mx / k + bounds.x;
  const wy = my / k + bounds.y;
  return { z: view.z, x: area.w / 2 - wx * view.z, y: area.h / 2 - wy * view.z };
}

/** Molette : px selon le mode de la molette (ligne, page). */
export function wheelDelta(e: { deltaX: number; deltaY: number; deltaMode: number }, page: Area) {
  if (e.deltaMode === 1) return { dx: e.deltaX * 16, dy: e.deltaY * 16 };
  if (e.deltaMode === 2) return { dx: e.deltaX * page.w, dy: e.deltaY * page.h };
  return { dx: e.deltaX, dy: e.deltaY };
}

/** Facteur de zoom d'un cran de molette (Ctrl ou pincement du pavé), borné pour rester doux. */
export function wheelZoomFactor(dy: number): number {
  return Math.pow(2, -Math.max(-60, Math.min(60, dy)) / 150);
}
