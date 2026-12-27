import { pageId } from "../../../../../src/report/sources-types.ts";

/**
 * Note la page de chaque source avant `withPersona`, qui change la langue. `only` : seulement les
 * sources de ces pages (filtre « Outdated »).
 */
export function withPageId<T extends { locale: string; viewport: string; persona?: string }>(
  list: T[],
  routeKeyOf: (source: T) => string | undefined,
  only?: ReadonlySet<string> | null,
): Array<T & { pageId?: string }> {
  return list.flatMap((x) => {
    const routeKey = routeKeyOf(x);
    const id = routeKey === undefined ? undefined : pageId({ ...x, routeKey });
    return only && !(id && only.has(id)) ? [] : [{ ...x, pageId: id }];
  });
}

/** État de la recherche : terme, nombre de captures trouvées, rang de celle qui est sélectionnée. */
export type CanvasSearch = { q: string; hits: number; hit: number };

/**
 * Personas (comptes de test) : la persona rejoint la langue (`fr · agence`). Chaque compte a
 * ainsi sa ligne dans chaque section ; sans persona, rien ne change.
 */
export function withPersona<T extends { locale: string; persona?: string }>(list: T[]): T[] {
  return list.map((x) => (x.persona ? { ...x, locale: `${x.locale} · ${x.persona}` } : x));
}

/** Ordre des lignes d'une section : compte par compte, puis les langues dans l'ordre de la config. */
export function localeOrder(locales: string[] = [], personas: string[] = []): string[] {
  return personas.length ? personas.flatMap((p) => locales.map((l) => `${l} · ${p}`)) : locales;
}

/** Compteur de la barre : « 318 images ». */
export function countText(images: number): string {
  return `${images} ${images === 1 ? "image" : "images"}`;
}

/** Position dans les résultats : « 2/5 », « no match », ou rien sans recherche. */
export function hitsText(search: CanvasSearch): string {
  if (!search.q) return "";
  if (!search.hits) return "no match";
  // Une autre capture est sélectionnée : seul le total a un sens.
  return search.hit < 0 ? `${search.hits}` : `${search.hit + 1}/${search.hits}`;
}
