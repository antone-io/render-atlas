// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { ReportHistory, ReportInfo } from "../../../src/report/history-types.ts";
import { formatDate } from "./format.ts";
import type { ReportView } from "./report-source.ts";

export function isReportHistory(value: unknown): value is ReportHistory {
  const history = value as Partial<ReportHistory> | null;
  return Boolean(history && history.version === 1 && Array.isArray(history.reports));
}

/** Libellé d'une version : « Mobile redesign · 5 Dec 2026, 21:30 · 128 captures · stopped ». */
export function reportLabel(report: ReportInfo): string {
  return [
    report.name,
    formatDate(report.startedAt) || report.id,
    `${report.captures} ${report.captures === 1 ? "capture" : "captures"}`,
    report.live ? "live" : report.interrupted ? "stopped" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Options du choix de version, et la version affichée. Valeur vide : le rapport courant du serveur
 * quand il n'est pas dans la liste (dossier ouvert hors de `outDir`), pour pouvoir y revenir.
 */
export function versionOptions(
  history: ReportHistory,
  id: string | null,
): { value: string; options: Array<{ value: string; label: string }> } {
  const options = history.reports.map((r) => ({ value: r.id, label: reportLabel(r) }));
  const listed = history.reports.some((r) => r.id === history.current);
  if (!listed) options.unshift({ value: "", label: "Current report" });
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
