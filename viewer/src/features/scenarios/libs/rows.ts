import { reportUrl } from "@/libs/report-source";
import type { ScenarioRecord } from "@core/report/scenarios-types";
import { scenarioContext, type CaptureContext } from "@/libs/capture-context";
import { matchesStatus } from "./step-errors";

/** Largeur maximale d'une capture dans une ligne (px CSS). */
export const SHOT_MAX_WIDTH = 410;
export const ALL = "all";

export type ShotSize = { width: number; height: number; shownWidth: number; shownHeight: number };
export type Shot = {
  file: string;
  name: string;
  size: ShotSize | null;
  /** Texte de « Copy context » (menu du clic droit). */
  context: CaptureContext;
};
export type Row = Omit<ScenarioRecord, "status"> & {
  id: string;
  status: "ok" | "failed";
  shots: Shot[];
  /** Cadre commun des captures de la ligne : taille de la plus grande affichée. */
  frame: { width: number; height: number } | null;
};
export type Filters = {
  page: string;
  status: string;
  viewport: string;
  locale: string;
  query: string;
};

/** Taille affichée : `max` px de large au plus, proportions gardées. */
export function shotSize(
  width: number | undefined,
  height: number | undefined,
  max = SHOT_MAX_WIDTH,
): ShotSize | null {
  if (!width || !height) return null;
  const shown = Math.min(width, max);
  return {
    width,
    height,
    shownWidth: Math.round(shown),
    shownHeight: Math.round((height * shown) / width),
  };
}

export function toRows(scenarios: ScenarioRecord[]): Row[] {
  return [...scenarios]
    .sort(
      (a, b) =>
        a.routeKey.localeCompare(b.routeKey) ||
        a.viewport.localeCompare(b.viewport) ||
        a.locale.localeCompare(b.locale),
    )
    .map((s, i) => {
      const shots = s.steps
        .filter((st) => st.file)
        .map((st) => ({
          file: st.file!,
          name: st.name ?? st.label,
          size: shotSize(st.width, st.height),
          context: scenarioContext(s, { ...st, file: st.file! }),
        }));
      const sizes = shots.map((sh) => sh.size).filter((size): size is ShotSize => Boolean(size));
      return {
        ...s,
        id: String(i),
        // Statut inconnu (rapport d'une autre version) : montré comme un échec plutôt que caché.
        status: s.status === "ok" ? "ok" : "failed",
        blocked: s.blocked ?? [],
        shots,
        frame: sizes.length
          ? {
              width: Math.max(...sizes.map((sz) => sz.shownWidth)),
              height: Math.max(...sizes.map((sz) => sz.shownHeight)),
            }
          : null,
      };
    });
}

/** `skip` ignore un filtre : les compteurs d'un groupe reflètent les autres filtres actifs. */
export function filterRows(rows: Row[], filters: Filters, skip?: keyof Filters): Row[] {
  const query = filters.query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (skip === "page" || filters.page === ALL || r.routeKey === filters.page) &&
      (skip === "status" || matchesStatus(r, filters.status, ALL)) &&
      (skip === "viewport" || filters.viewport === ALL || r.viewport === filters.viewport) &&
      (skip === "locale" || filters.locale === ALL || r.locale === filters.locale) &&
      (!query || `${r.name} ${r.title} ${r.routeKey}`.toLowerCase().includes(query)),
  );
}

export function groupRows(rows: Row[]): [string, Row[]][] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.routeKey, [...(groups.get(row.routeKey) ?? []), row]);
  return [...groups];
}

export function uniqueValues(rows: Row[], key: "viewport" | "locale" | "routeKey"): string[] {
  return [...new Set(rows.map((r) => r[key]))].sort();
}

export function countBy(rows: Row[], key: (row: Row) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return counts;
}

export function imageUrl(file: string): string {
  return reportUrl(file);
}

export function formatSeconds(ms: number | undefined): string | null {
  return ms === undefined ? null : `${(ms / 1000).toFixed(1)} s`;
}
