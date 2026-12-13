// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { ScenarioStepRecord } from "../../../../../src/report/scenarios-types.ts";
import { ERRORS, matchesStatus, stepErrorCount } from "./step-errors.ts";

/** Valeur « tout » de chaque filtre. */
export const ALL = "all";

export type Filters = {
  page: string;
  status: string;
  viewport: string;
  locale: string;
  /** Persona (compte de test) ; `all` sans personas. */
  persona: string;
  query: string;
};

/** Champs d'une ligne lus par les filtres (la ligne complète vit dans `rows.ts`). */
export type FilterableRow = {
  routeKey: string;
  status: string;
  viewport: string;
  locale: string;
  persona?: string;
  name: string;
  title: string;
  steps: ScenarioStepRecord[];
};

/** Valeurs d'un groupe de filtres, avec le nombre de lignes de chacune. */
export type FilterChoices = { values: string[]; counts: Map<string, number>; total: number };

export const EMPTY_FILTERS: Filters = {
  page: ALL,
  status: ALL,
  viewport: ALL,
  locale: ALL,
  persona: ALL,
  query: "",
};

/** `skip` ignore un filtre : les compteurs d'un groupe reflètent les autres filtres actifs. */
export function filterRows<T extends FilterableRow>(
  rows: T[],
  filters: Filters,
  skip?: keyof Filters,
): T[] {
  const query = filters.query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (skip === "page" || filters.page === ALL || r.routeKey === filters.page) &&
      (skip === "status" || matchesStatus(r, filters.status, ALL)) &&
      (skip === "viewport" || filters.viewport === ALL || r.viewport === filters.viewport) &&
      (skip === "locale" || filters.locale === ALL || r.locale === filters.locale) &&
      (skip === "persona" || filters.persona === ALL || r.persona === filters.persona) &&
      (!query || `${r.name} ${r.title} ${r.routeKey}`.toLowerCase().includes(query)),
  );
}

export function groupRows<T extends { routeKey: string }>(rows: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(row.routeKey, [...(groups.get(row.routeKey) ?? []), row]);
  return [...groups];
}

export function uniqueValues<T extends FilterableRow>(
  rows: T[],
  key: "viewport" | "locale" | "routeKey" | "persona",
): string[] {
  return [...new Set(rows.map((r) => r[key]).filter((v): v is string => Boolean(v)))].sort();
}

export function countBy<T>(rows: T[], key: (row: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return counts;
}

/** Filtre de statut : ok, failed, puis « errors » s'il sert (il recoupe ok et failed). */
export function statusChoices<T extends FilterableRow>(rows: T[], filters: Filters): FilterChoices {
  const scoped = filterRows(rows, filters, "status");
  const values = ["ok", "failed"].filter((s) => rows.some((r) => r.status === s));
  const counts = countBy(scoped, (r) => r.status);
  counts.set(ERRORS, scoped.filter((r) => stepErrorCount(r.steps) > 0).length);
  if (rows.some((r) => stepErrorCount(r.steps) > 0)) values.push(ERRORS);
  return { values, counts, total: scoped.length };
}

/** Filtre d'écran ou de langue : compteurs selon les autres filtres actifs. */
export function fieldChoices<T extends FilterableRow>(
  rows: T[],
  filters: Filters,
  key: "viewport" | "locale" | "persona",
): FilterChoices {
  const scoped = filterRows(rows, filters, key);
  return {
    values: uniqueValues(rows, key),
    counts: countBy(scoped, (r) => r[key] ?? ""),
    total: scoped.length,
  };
}

/** Chemin affiché d'une route : `index` est la racine. */
export function routeLabel(routeKey: string): string {
  return `/${routeKey === "index" ? "" : routeKey}`;
}
