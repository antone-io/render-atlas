/**
 * Vue du canevas : zoom, déplacement, cadrage, mini-carte et recherche.
 * Fonctions pures (pas de DOM) : le composant applique le résultat en une transformation.
 */
import type { CanvasItem, Rect } from "./layout.js";

/** x, y : décalage du monde en px d'écran ; z : zoom. */
export type View = { x: number; y: number; z: number };
export type Area = { w: number; h: number };

export const MIN_Z = 0.02;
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
 * Classes de niveau de zoom du monde : les petits libellés disparaissent en zoom arrière,
 * les pixels restent nets en zoom avant.
 */
export function zoomClasses(z: number): Record<"zs" | "zr" | "zh" | "px", boolean> {
  return { zs: z < 0.45, zr: z < 0.28, zh: z < 0.08, px: z >= 2 };
}

/** Indices des captures qui contiennent le texte cherché (sans casse). */
export function searchItems(items: Pick<CanvasItem, "search">[], query: string): number[] {
  const t = query.trim().toLowerCase();
  if (!t) return [];
  return items.flatMap((it, i) => (it.search.toLowerCase().includes(t) ? [i] : []));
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
