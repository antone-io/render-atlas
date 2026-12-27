/** Point et cadre en px de la fenêtre. Fonctions pures, testées par Vitest depuis la racine. */
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };

/** Place actuelle d'un point accroché à une image ; null si l'image ou le point ne se voit plus. */
export type Anchor = () => Point | null;

const contains = (b: Box, p: Point) =>
  p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/**
 * Accroche `start` à une image : il garde sa place dans l'image quand elle bouge ou change de taille.
 * `image` rend son cadre du moment (null : retirée), `area` la zone où elle se voit.
 */
export function anchorTo(start: Point, image: () => Box | null, area?: () => Box | null): Anchor {
  const first = image();
  const fx = first?.w ? (start.x - first.x) / first.w : 0;
  const fy = first?.h ? (start.y - first.y) / first.h : 0;
  return () => {
    const now = first && image();
    if (!now) return null;
    const point = { x: now.x + fx * now.w, y: now.y + fy * now.h };
    const zone = area?.();
    return zone && !contains(zone, point) ? null : point;
  };
}

/** Le point accroché a quitté sa place de départ (tolérance : arrondis d'un pixel). */
export function hasMoved(start: Point, now: Point | null): boolean {
  return !now || Math.hypot(now.x - start.x, now.y - start.y) > 1;
}

/** Cadre d'un élément ; null s'il n'est plus dans la page. */
export function elementBox(el: Element): Box | null {
  if (!el.isConnected) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}
