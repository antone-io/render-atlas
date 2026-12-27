import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

/** `atlas-data.js` est réécrit chaque seconde par la capture : plus vieux, elle ne tourne plus. */
const RUNNING_MS = 30_000;

/**
 * Données d'un rapport sans `summary.json`, lues dans son `atlas-data.js` : capture en cours, ou
 * tuée avant d'écrire ses JSON. Null si le fichier manque ou est illisible.
 */
export function readLiveData(reportDir: string): Record<string, unknown> | null {
  try {
    const text = readFileSync(path.join(reportDir, "atlas-data.js"), "utf8");
    const json = text.replace(/^\s*window\.__ATLAS_DATA__\s*=\s*/, "").replace(/;\s*$/, "");
    const data = JSON.parse(json) as unknown;
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Un JSON du rapport lu dans `atlas-data.js`, `undefined` s'il n'y est pas. Hors capture en
 * cours (`live`), le résumé est marqué interrompu : la capture n'a pas pu le faire elle-même.
 */
export function readLiveJson(reportDir: string, name: string, live: boolean): unknown {
  const value = readLiveData(reportDir)?.[name];
  if (name !== "summary.json" || live || !value || typeof value !== "object") return value;
  return { ...value, interrupted: true };
}

/** Écriture puis renommage : un arrêt au milieu ne laisse jamais un JSON à moitié écrit. */
export function writeJson(file: string, data: unknown, pretty = true): void {
  writeFileSync(`${file}.tmp`, JSON.stringify(data, null, pretty ? 2 : undefined));
  renameSync(`${file}.tmp`, file);
}

/**
 * Rapport sans `summary.json` (capture tuée) : écrit ses JSON depuis `atlas-data.js`.
 * Refusé tant que la capture tourne : elle seule écrit dans son dossier.
 */
export function recoverReport(reportDir: string): void {
  if (existsSync(path.join(reportDir, "summary.json"))) return;
  const age = Date.now() - statSync(path.join(reportDir, "atlas-data.js")).mtimeMs;
  if (readLiveData(reportDir)?.__live === true && age < RUNNING_MS)
    throw new Error(
      `A capture is still writing ${reportDir}: wait for its end (just killed? try again in ${RUNNING_MS / 1000} s)`,
    );
  // `summary.json` en dernier : sa présence dit que le rapport est complet.
  for (const name of ["states.json", "scenarios.json", "summary.json"]) {
    const value = readLiveJson(reportDir, name, false);
    if (value !== undefined) writeJson(path.join(reportDir, name), value);
  }
}
