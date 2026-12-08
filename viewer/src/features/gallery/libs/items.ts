import { reportUrl } from "@/libs/report-source";
import type { PageResult } from "@core/report/types";
import { statusOf, type CaptureStatus } from "@core/report/status";

/** `state` et non `status` : PageResult.status est déjà le code HTTP. */
export type Item = PageResult & { id: string; group: string; state: CaptureStatus };

export type Filters = { status: string; viewport: string; locale: string; query: string };

export const ALL = "all";
export const STATUS_ORDER: CaptureStatus[] = ["ok", "redirect", "warn", "loading", "failed"];

export function toItems(results: PageResult[]): Item[] {
  return results
    .map((r, i) => ({ ...r, id: `${i}`, group: r.routeKey.split("/")[0] || "root", state: statusOf(r) }))
    .sort((a, b) => a.routeKey.localeCompare(b.routeKey) || a.viewport.localeCompare(b.viewport) || a.locale.localeCompare(b.locale));
}

/** `skip` ignore un filtre : les compteurs d'un groupe de filtres reflètent les autres filtres actifs. */
export function filterItems(items: Item[], filters: Filters, skip?: keyof Filters): Item[] {
  const query = filters.query.trim().toLowerCase();
  return items.filter(
    (item) =>
      (skip === "status" || filters.status === ALL || item.state === filters.status) &&
      (skip === "viewport" || filters.viewport === ALL || item.viewport === filters.viewport) &&
      (skip === "locale" || filters.locale === ALL || item.locale === filters.locale) &&
      (!query || item.route.toLowerCase().includes(query) || item.routeKey.toLowerCase().includes(query)),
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

export function uniqueValues(items: Item[], key: "viewport" | "locale"): string[] {
  return [...new Set(items.map((item) => item[key]))];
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

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function imageUrl(file: string): string {
  return reportUrl(file);
}
