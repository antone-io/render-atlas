// Imports relatifs seulement : fonctions pures testées par Vitest depuis la racine du dépôt.
import { statusOf, type CaptureStatus } from "../../../../../src/report/status.ts";
import { pageId } from "../../../../../src/report/sources-types.ts";
import type { PageResult } from "../../../../../src/report/types.ts";

/** `state` et non `status` : PageResult.status est déjà le code HTTP. */
export type Item = PageResult & {
  id: string;
  /** Page à refaire pour cette image. */
  pageId: string;
  group: string;
  state: CaptureStatus;
  /** Code changé depuis la capture. */
  stale: boolean;
};

export type Filters = {
  status: string;
  viewport: string;
  locale: string;
  /** Persona (compte de test) ; `all` sans personas. */
  persona: string;
  /** `outdated` : seulement les images obsolètes. Absent : toutes. */
  code?: string;
  query: string;
};

export const ALL = "all";
export const OUTDATED = "outdated";
export const STATUS_ORDER: CaptureStatus[] = ["ok", "redirect", "warn", "loading", "failed"];

export function toItems(results: PageResult[], stale?: ReadonlySet<string>): Item[] {
  return results
    .map((r, i) => ({
      ...r,
      id: `${i}`,
      pageId: pageId(r),
      stale: Boolean(stale?.has(pageId(r))),
      group: r.routeKey.split("/")[0] || "root",
      state: statusOf(r),
    }))
    .sort(
      (a, b) =>
        a.routeKey.localeCompare(b.routeKey) ||
        (a.persona ?? "").localeCompare(b.persona ?? "") ||
        a.viewport.localeCompare(b.viewport) ||
        a.locale.localeCompare(b.locale),
    );
}

/** `skip` ignore un filtre : les compteurs d'un groupe de filtres reflètent les autres filtres actifs. */
export function filterItems(items: Item[], filters: Filters, skip?: keyof Filters): Item[] {
  const query = filters.query.trim().toLowerCase();
  return items.filter(
    (item) =>
      (skip === "status" || filters.status === ALL || item.state === filters.status) &&
      (skip === "viewport" || filters.viewport === ALL || item.viewport === filters.viewport) &&
      (skip === "locale" || filters.locale === ALL || item.locale === filters.locale) &&
      (skip === "code" || filters.code !== OUTDATED || item.stale) &&
      (skip === "persona" || filters.persona === ALL || item.persona === filters.persona) &&
      (!query ||
        item.route.toLowerCase().includes(query) ||
        item.routeKey.toLowerCase().includes(query)),
  );
}

export function countBy<T extends string>(items: Item[], key: (item: Item) => T): Map<T, number> {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

export function groupItems(items: Item[]): [string, Item[]][] {
  const groups = new Map<string, Item[]>();
  for (const item of items) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
  return [...groups];
}

export function uniqueValues(items: Item[], key: "viewport" | "locale" | "persona"): string[] {
  return [...new Set(items.map((item) => item[key]).filter((v): v is string => Boolean(v)))];
}

/** Persona en tête des métadonnées d'une capture : `agence · `, rien sans persona. */
export const personaPrefix = (item: { persona?: string }) =>
  item.persona ? `${item.persona} · ` : "";

/** Avertissements puis erreur d'une capture, dans l'ordre affiché sur la carte et la visionneuse. */
export function captureNotes(item: Pick<Item, "warnings" | "error">): string[] {
  return [...(item.warnings ?? []), ...(item.error ? [item.error] : [])];
}

/** Capture étroite (mobile) : affichée entière plutôt que rognée. */
export function isNarrow(item: Item): boolean {
  return item.width ? item.width < 640 : /mobile|phone/i.test(item.viewport);
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
}
