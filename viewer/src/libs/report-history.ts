// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { ReportHistory, ReportInfo } from "../../../src/report/history-types.ts";
import { countText, formatDate } from "./format.ts";
import type { ReportView } from "./report-source.ts";

export function isReportHistory(value: unknown): value is ReportHistory {
  const history = value as Partial<ReportHistory> | null;
  return Boolean(history && history.version === 1 && Array.isArray(history.reports));
}

/** Ce que montre une version dans la liste : sa date, puis un badge par information. */
export type ReportParts = {
  date: string;
  name?: string;
  /** Nombre d'images du rapport, le même que dans le canevas. */
  images: number;
  /** « 128 images » : bulle et lecteurs d'écran, le badge n'a que le nombre. */
  imagesText: string;
  status?: "live" | "stopped";
};

export function reportParts(report: ReportInfo): ReportParts {
  // Ancien serveur derrière une visionneuse de dev : il ne donne que le nombre de pages.
  const images = report.images ?? report.captures;
  const status = report.live ? "live" : report.interrupted ? "stopped" : undefined;
  return {
    date: formatDate(report.startedAt) || report.id,
    ...(report.name ? { name: report.name } : {}),
    images,
    imagesText: countText(images),
    ...(status ? { status } : {}),
  };
}

/**
 * Options du choix de version, et la version affichée. Valeur vide : le rapport courant du serveur
 * quand il n'est pas dans la liste (dossier ouvert hors de `outDir`), pour pouvoir y revenir.
 */
export function versionOptions(
  history: ReportHistory,
  id: string | null,
): { value: string; options: Array<{ value: string; report: ReportInfo | null }> } {
  const options: Array<{ value: string; report: ReportInfo | null }> = history.reports.map(
    (report) => ({ value: report.id, report }),
  );
  const listed = history.reports.some((r) => r.id === history.current);
  if (!listed) options.unshift({ value: "", report: null });
  return { value: id ?? (listed ? history.current! : ""), options };
}

/** Vue à ouvrir pour une version : la même, ou Pages si elle n'a pas d'états ou de scénarios. */
export function viewForReport(view: ReportView, report: ReportInfo | undefined): ReportView {
  if (view === "states" && report && !report.states) return "index";
  if (view === "scenarios" && report && !report.scenarios) return "index";
  return view;
}

/**
 * Nouvelle liste. Le rapport courant du serveur change quand une autre capture part, mais la page
 * déjà ouverte garde ses données : hors direct, `current` reste celui du premier chargement.
 */
export function mergeHistory(
  prev: ReportHistory | null,
  next: ReportHistory,
  live: boolean,
): ReportHistory {
  return prev?.reports.length && !live ? { ...next, current: prev.current } : next;
}
