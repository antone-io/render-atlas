import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

import type { ReportHistory, ReportInfo } from "../report/history-types.js";
import { readLiveData, reportImages } from "../report/read-report.js";
import type { Summary } from "../report/types.js";

type Entry = {
  info: ReportInfo;
  /** Sans `summary.json` ni résultat : capture à peine lancée, rien à montrer. */
  empty: boolean;
};

// Bilan d'un rapport, gardé tant que ses fichiers ne changent pas : la visionneuse demande
// l'historique souvent, et ses JSON peuvent peser plusieurs Mo.
const cache = new Map<string, { key: string; entry: Entry | null }>();

const textList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/** Date de début : celle du résumé, sinon celle du nom du dossier, sinon celle du fichier. */
function startOf(summary: Partial<Summary>, id: string, mtimeMs: number): string {
  if (typeof summary.startedAt === "string" && !Number.isNaN(Date.parse(summary.startedAt)))
    return summary.startedAt;
  const [, day, h, m] = /^(\d{4}-\d{2}-\d{2})_(\d{2})-?(\d{2})/.exec(id) ?? [];
  const named = Date.parse(`${day}T${h}:${m}:00`);
  return new Date(Number.isNaN(named) ? mtimeMs : named).toISOString();
}

function readEntry(dir: string, recovered: boolean, mtimeMs: number): Entry | null {
  const data = recovered ? readLiveData(dir) : null;
  const summary = (
    recovered
      ? data?.["summary.json"]
      : JSON.parse(readFileSync(path.join(dir, "summary.json"), "utf8"))
  ) as Partial<Summary> | null | undefined;
  // Ancien format ou fichier étranger : la visionneuse ne saurait pas l'ouvrir.
  if (!summary || !Array.isArray(summary.results)) return null;
  const results = summary.results.filter((r) => r && typeof r === "object");
  const has = (name: string) => Boolean(data?.[name]) || existsSync(path.join(dir, name));
  const listOf = (option: unknown, field: "viewport" | "locale") => {
    const list = textList(option);
    return list.length ? list : [...new Set(textList(results.map((r) => r[field])))];
  };
  const id = path.basename(dir);
  return {
    empty: recovered && !results.length,
    info: {
      id,
      ...(typeof summary.name === "string" && summary.name ? { name: summary.name } : {}),
      startedAt: startOf(summary, id, mtimeMs),
      captures: results.filter((r) => r.file).length,
      images: reportImages(dir, results, data),
      viewports: listOf(summary.options?.viewports, "viewport"),
      locales: listOf(summary.options?.locales, "locale"),
      states: has("states.json"),
      scenarios: has("scenarios.json"),
      ...(recovered || summary.interrupted ? { interrupted: true } : {}),
    },
  };
}

/** Date et taille d'un fichier : change quand il est réécrit. Vide s'il n'existe pas. */
function stampOf(file: string): string {
  const stat = statSync(file, { throwIfNoEntry: false });
  return stat ? `${stat.mtimeMs}|${stat.size}` : "";
}

/** Bilan d'un dossier, null si ce n'est pas un rapport lisible. */
function entryOf(dir: string): Entry | null {
  try {
    // Capture tuée avant la fin : ses résultats ne sont que dans `atlas-data.js`.
    const recovered = !existsSync(path.join(dir, "summary.json"));
    const file = path.join(dir, recovered ? "atlas-data.js" : "summary.json");
    const { mtimeMs, size } = statSync(file);
    const others = ["scenarios.json", "states.json"].map((name) => stampOf(path.join(dir, name)));
    const key = [file, mtimeMs, size, ...others].join("|");
    const known = cache.get(dir);
    if (known?.key === key) return known.entry;
    let entry: Entry | null = null;
    try {
      entry = readEntry(dir, recovered, mtimeMs);
    } catch {
      // JSON cassé : rapport ignoré, jusqu'à ce que le fichier change.
    }
    cache.set(dir, { key, entry });
    return entry;
  } catch {
    return null;
  }
}

/** Le dossier contient un rapport à montrer (fini, interrompu ou tué). */
export function isReport(dir: string): boolean {
  const entry = entryOf(dir);
  return Boolean(entry && !entry.empty);
}

/** Rapports de `outDir`, le plus récent d'abord. `live` : dossier de la capture en cours. */
export function listReports(outDir: string, live: string | null = null): ReportInfo[] {
  let names: string[];
  try {
    names = readdirSync(outDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
  const reports: ReportInfo[] = [];
  for (const name of names) {
    const dir = path.join(outDir, name);
    const entry = entryOf(dir);
    if (!entry) continue;
    if (dir === live) {
      const { interrupted: _interrupted, ...info } = entry.info;
      reports.push({ ...info, live: true });
    } else if (!entry.empty) reports.push(entry.info);
  }
  // Tri par date : avec un nom ou un suffixe (`-2`, `-10`), l'ordre des dossiers est faux.
  return reports.sort(
    (a, b) =>
      Date.parse(b.startedAt) - Date.parse(a.startedAt) ||
      b.id.localeCompare(a.id, "en", { numeric: true }),
  );
}

/** Dossier du rapport le plus récent de `outDir`, null si aucun. */
export function findLatestReport(outDir: string): string | null {
  const [latest] = listReports(outDir);
  return latest ? path.join(outDir, latest.id) : null;
}

export function reportHistory(
  outDir: string,
  reportDir: string | null,
  live: boolean,
): ReportHistory {
  const reports = listReports(outDir, live ? reportDir : null);
  const id = reportDir && path.dirname(reportDir) === outDir ? path.basename(reportDir) : null;
  return { version: 1, current: reports.some((r) => r.id === id) ? id : null, reports };
}

/**
 * Dossier du rapport `id` (segment d'URL encodé), null s'il n'existe pas. Un rapport lisible,
 * enfant direct de `outDir`, et pas un lien : rien d'autre du disque ne peut être servi.
 */
export function findReport(
  outDir: string,
  encodedId: string,
  live: string | null = null,
): string | null {
  try {
    const id = decodeURIComponent(encodedId);
    if (!id || id === "." || id === ".." || /[/\\\0]/.test(id)) return null;
    const dir = path.join(outDir, id);
    if (realpathSync(dir) !== path.join(realpathSync(outDir), id)) return null;
    return dir === live || isReport(dir) ? dir : null;
  } catch {
    return null;
  }
}
