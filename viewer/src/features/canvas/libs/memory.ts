/**
 * Mémoire du canevas dans l'onglet : la capture choisie. Un changement de version recharge la
 * page ; on retrouve ainsi la même capture dans l'autre version, pour comparer.
 * Fonctions pures, imports relatifs seulement : testées par Vitest depuis la racine du dépôt.
 */
import type { CanvasItem, ItemKind } from "./layout.ts";

/** Ce qui désigne une capture d'une version à l'autre : son index change, pas sa route ni son titre. */
export type SavedItem = {
  kind: ItemKind;
  route: string;
  locale: string;
  viewport: string;
  title: string;
  file: string | null;
};
/** Stockage minimal (`sessionStorage` en vrai, un objet en test). */
export type MemoryStorage = Pick<Storage, "getItem" | "setItem">;

const KEY = "render-atlas:canvas";

const isText = (value: unknown): value is string => typeof value === "string";

const FIELDS = ["kind", "route", "locale", "viewport", "title"] as const;

/** Capture gardée ; null si rien, JSON cassé, forme inconnue ou stockage refusé. */
export function readMemory(storage: MemoryStorage | null): SavedItem | null {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? "null") as { item?: SavedItem } | null;
    const item = saved?.item;
    return item && FIELDS.every((key) => isText(item[key])) ? item : null;
  } catch {
    return null;
  }
}

export function writeMemory(storage: MemoryStorage | null, item: SavedItem | null): void {
  try {
    storage?.setItem(KEY, JSON.stringify({ item }));
  } catch {
    // Stockage plein ou refusé : la vue repartira de zéro, sans gravité.
  }
}

export function savedItem({ kind, title, file, view }: CanvasItem): SavedItem {
  return { kind, ...view, title, file };
}

/**
 * La même capture dans une autre version : même type, route, langue, écran et titre (le même
 * fichier si plusieurs éléments ont ce titre), sinon la page de cette route, dans la même vue si
 * elle existe, sinon sur le même écran. Rien si la route est absente.
 */
export function findSaved(items: CanvasItem[], saved: SavedItem | null): CanvasItem | undefined {
  if (!saved) return undefined;
  const onRoute = items.filter((it) => it.view.route === saved.route);
  const sameScreen = (it: CanvasItem) => it.view.viewport === saved.viewport;
  const sameView = (it: CanvasItem) => sameScreen(it) && it.view.locale === saved.locale;
  const alike = onRoute.filter(
    (it) => sameView(it) && it.kind === saved.kind && it.title === saved.title,
  );
  const pages = onRoute.filter((it) => it.kind === "page");
  return (
    alike.find((it) => it.file === saved.file) ??
    alike[0] ??
    pages.find(sameView) ??
    pages.find(sameScreen) ??
    pages[0]
  );
}
