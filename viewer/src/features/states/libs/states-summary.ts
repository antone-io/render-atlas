// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { StatesPage } from "../../../../../src/report/states-types.ts";

/** Chiffres de l'en-tête de la vue. */
export type StatesSummary = { pages: number; seconds: number; truncated: number };

/** Pages au plafond d'états (`truncated`) et durée totale, arrondie à la seconde. */
export function summarizePages(pages: StatesPage[]): StatesSummary {
  return {
    pages: pages.length,
    seconds: Math.round(pages.reduce((n, p) => n + (p.ms ?? 0), 0) / 1000),
    truncated: pages.filter((p) => p.truncated).length,
  };
}
