/**
 * Sélection de captures du canevas : cocher, cadre à la souris, textes copiés pour le groupe.
 * Fonctions pures (pas de DOM), imports relatifs : testées par Vitest depuis la racine du dépôt.
 */
import {
  formatCaptureContext,
  imagePath,
  type CaptureContext,
} from "../../../libs/capture-context.ts";
import type { Rect } from "./layout.ts";
import { overlaps } from "./view.ts";

type Item = { file: string | null; pageId?: string; context: CaptureContext };

/** Ajoute la capture à la fin, ou la retire. */
export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
}

/** Ajoute les captures pas encore choisies. */
export function addIds(ids: readonly string[], more: readonly string[]): string[] {
  return [...new Set([...ids, ...more])];
}

/** Cadre entre deux points, quel que soit le sens du geste. */
export function rectBetween(ax: number, ay: number, bx: number, by: number): Rect {
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(bx - ax),
    h: Math.abs(by - ay),
  };
}

/** Captures touchées par le cadre, même en partie. */
export function idsIn(items: readonly (Rect & { id: string })[], frame: Rect): string[] {
  return items.filter((it) => overlaps(it, frame)).map((it) => it.id);
}

/** Plus petit cadre autour des captures ; null sans capture. */
export function boundsOf(items: readonly Rect[]): Rect | null {
  if (!items.length) return null;
  // Pas de `Math.min(...)` : un groupe peut avoir des dizaines de milliers de captures.
  let [x, y, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const it of items) {
    x = Math.min(x, it.x);
    y = Math.min(y, it.y);
    right = Math.max(right, it.x + it.w);
    bottom = Math.max(bottom, it.y + it.h);
  }
  return { x, y, w: right - x, h: bottom - y };
}

/** Pages à refaire pour le groupe, une fois chacune. */
export function pagesOf(items: readonly Pick<Item, "pageId">[]): string[] {
  return [...new Set(items.flatMap((it) => it.pageId ?? []))];
}

/** Chemins des images, un par ligne. « Also here » reprend l'image d'une autre page : une fois. */
export function groupPaths(items: readonly Pick<Item, "file">[], reportDir: string | null): string {
  return [...new Set(items.flatMap((it) => (it.file ? [imagePath(it.file, reportDir)] : [])))].join(
    "\n",
  );
}

/** Contextes du groupe, au même format que pour une capture, séparés par une ligne vide. */
export function groupContext(
  items: readonly Pick<Item, "context">[],
  reportDir: string | null,
): string {
  return [...new Set(items.map((it) => formatCaptureContext(it.context, reportDir)))].join("\n\n");
}
