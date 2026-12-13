import type { CanvasLayout } from "./layout.js";

/** Couple langue et écran affiché. */
export type CanvasPick = { locale: string; viewport: string };

/** État de la recherche : terme, indices trouvés, résultat courant. */
export type CanvasSearch = { q: string; hits: number[]; hit: number };

export const NO_SEARCH: CanvasSearch = { q: "", hits: [], hit: -1 };

/**
 * Personas (comptes de test) : la persona rejoint la langue (`fr · agence`). Chaque compte a
 * ainsi sa disposition et son choix dans le filtre de langue ; sans persona, rien ne change.
 */
export function withPersona<T extends { locale: string; persona?: string }>(list: T[]): T[] {
  return list.map((x) => (x.persona ? { ...x, locale: `${x.locale} · ${x.persona}` } : x));
}

/** Compte des pages d'un couple langue et écran (compteur des filtres). */
export function pagesOf(
  layouts: Pick<CanvasLayout, "locale" | "viewport" | "sections">[],
  locale: string,
  viewport: string,
): number {
  return layouts.find((l) => l.locale === locale && l.viewport === viewport)?.sections.length ?? 0;
}

/** Choix d'un filtre. Couple absent (pas de mobile en anglais, par exemple) : l'autre filtre suit. */
export function nextPick(
  layouts: CanvasPick[],
  current: CanvasPick,
  key: keyof CanvasPick,
  value: string,
): CanvasPick {
  const next = { locale: current.locale, viewport: current.viewport, [key]: value };
  if (!layouts.some((l) => l.locale === next.locale && l.viewport === next.viewport)) {
    const other = key === "locale" ? "viewport" : "locale";
    const found = layouts.find((l) => l[key] === value);
    if (found) next[other] = found[other];
  }
  return next;
}

/** Compteur de la barre : « 3 images · 1 page ». */
export function countText(images: number, pages: number): string {
  return `${images} ${images === 1 ? "image" : "images"} · ${pages} ${pages === 1 ? "page" : "pages"}`;
}

/** Position dans les résultats : « 2/5 », « no match », ou rien sans recherche. */
export function hitsText(search: CanvasSearch): string {
  if (!search.q) return "";
  return search.hits.length ? `${search.hit + 1}/${search.hits.length}` : "no match";
}
