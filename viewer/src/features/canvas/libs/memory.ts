/**
 * Mémoire du canevas dans l'onglet : langue, écran et capture choisis. Un changement de version
 * recharge la page ; on retrouve ainsi la même vue dans l'autre version, pour comparer.
 * Fonctions pures, imports relatifs seulement : testées par Vitest depuis la racine du dépôt.
 */
import type { CanvasPick } from "./filters.ts";
import type { CanvasItem, ItemKind } from "./layout.ts";

/** Ce qui désigne une capture d'une version à l'autre : son index change, pas sa route ni son titre. */
export type SavedItem = { kind: ItemKind; route: string; title: string; file: string | null };
export type CanvasMemory = { pick: CanvasPick | null; item: SavedItem | null };
/** Stockage minimal (`sessionStorage` en vrai, un objet en test). */
export type MemoryStorage = Pick<Storage, "getItem" | "setItem">;

const KEY = "render-atlas:canvas";
const EMPTY: CanvasMemory = { pick: null, item: null };

const isText = (value: unknown): value is string => typeof value === "string";

/** Mémoire de l'onglet ; vide si rien, JSON cassé, forme inconnue ou stockage refusé. */
export function readMemory(storage: MemoryStorage | null): CanvasMemory {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? "null") as Partial<CanvasMemory> | null;
    const { pick, item } = saved ?? {};
    return {
      pick: pick && isText(pick.locale) && isText(pick.viewport) ? pick : null,
      item: item && isText(item.kind) && isText(item.route) && isText(item.title) ? item : null,
    };
  } catch {
    return EMPTY;
  }
}

export function writeMemory(storage: MemoryStorage | null, memory: CanvasMemory): void {
  try {
    storage?.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Stockage plein ou refusé : la vue repartira de zéro, sans gravité.
  }
}

export function savedItem(item: CanvasItem): SavedItem {
  return { kind: item.kind, route: item.context.route, title: item.title, file: item.file };
}

/**
 * La même capture dans une autre disposition : même type, route et titre (le même fichier si
 * plusieurs éléments ont ce titre), sinon la page de cette route. -1 : route absente.
 */
export function findSaved(items: CanvasItem[], saved: SavedItem | null): number {
  if (!saved) return -1;
  const onRoute = (it: CanvasItem) => it.context.route === saved.route;
  const same = (it: CanvasItem) =>
    it.kind === saved.kind && it.title === saved.title && onRoute(it);
  const exact = items.findIndex((it) => same(it) && it.file === saved.file);
  if (exact >= 0) return exact;
  const alike = items.findIndex(same);
  return alike >= 0 ? alike : items.findIndex((it) => it.kind === "page" && onRoute(it));
}

/** Disposition du choix ; couple absent de cette version : même écran, sinon même langue, sinon la première. */
export function layoutFor<T extends CanvasPick>(
  layouts: T[],
  pick: CanvasPick | null,
): T | undefined {
  const sameViewport = (l: T) => l.viewport === pick?.viewport;
  const sameLocale = (l: T) => l.locale === pick?.locale;
  return (
    layouts.find((l) => sameViewport(l) && sameLocale(l)) ??
    layouts.find(sameViewport) ??
    layouts.find(sameLocale) ??
    layouts[0]
  );
}
