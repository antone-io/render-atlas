// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type {
  RefreshStatus,
  SourceChange,
  StalePage,
  StaleReport,
} from "../../../src/report/stale-types.ts";

export function isStaleReport(value: unknown): value is StaleReport {
  const report = value as Partial<StaleReport> | null;
  return Boolean(report && report.version === 1 && report.pages && Array.isArray(report.causes));
}

/** Pages qui attendent encore leur nouvelle image : le badge « Refreshing » part une page à la fois. */
export function waitingPages(refresh: RefreshStatus | null): Set<string> {
  const updated = new Set(refresh?.updated);
  return new Set(refresh?.pages.filter((id) => !updated.has(id)));
}

/** Image déjà refaite par ce rafraîchissement, même si sa page est encore en cours. */
export function isFresh(refresh: RefreshStatus | null | undefined, file: string | null): boolean {
  return Boolean(
    refresh?.dir && refresh.state === "running" && file?.startsWith(`${refresh.dir}/`),
  );
}

/** Image (ou emplacement vide) qui attend sa nouvelle capture : elle porte le reflet. */
export function isWaiting(
  image: { pageId?: string; file: string | null },
  waiting: ReadonlySet<string>,
  refresh: RefreshStatus | null | undefined,
): boolean {
  return Boolean(image.pageId && waiting.has(image.pageId)) && !isFresh(refresh, image.file);
}

/** Fichiers nommés dans une bulle : au-delà, « and N more ». */
const NAMED = 3;

const MARK: Record<SourceChange["change"], string> = {
  changed: "",
  deleted: " (deleted)",
  added: " (new)",
};

export const changeText = (change: SourceChange) => `${change.file}${MARK[change.change]}`;

/** Fichiers changés, un par ligne : quelques noms, puis « and 4 more ». */
export function changeLines(page: StalePage, max = NAMED): string[] {
  const named = page.changes.slice(0, max).map(changeText);
  const more = page.total - named.length;
  return more > 0 ? [...named, `and ${more} more`] : named;
}

/** Causes communes : « src/app/layout.tsx · 12 pages ». */
export function causeLines(report: StaleReport): string[] {
  return report.causes.map(
    (cause) => `${changeText(cause)} · ${cause.pages} ${cause.pages === 1 ? "page" : "pages"}`,
  );
}

/** État du code d'une page, pour le panneau du canevas. Null sans données du serveur. */
export function codeText(report: StaleReport | null, id: string | undefined): string | null {
  if (!report || !id) return null;
  const page = report.pages[id];
  // Capture d'avant le suivi du code : dit ici seulement, un badge ferait croire à un problème.
  if (!page) return "Unknown (no code tracking for this capture)";
  return page.total ? `Changed: ${changeLines(page).join(", ")}` : "Up to date";
}
