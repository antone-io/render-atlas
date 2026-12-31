import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { countImages } from "./images.js";
import { endScenario } from "./live-scenarios.js";
import type { ScenariosReport } from "./scenarios-types.js";
import type { StatesJson } from "./states-types.js";
import type { PageResult } from "./types.js";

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
 * cours (`live`), le résumé est marqué interrompu, et ses scénarios ne sont plus en cours : la
 * capture n'a pas pu le faire elle-même.
 */
export function readLiveJson(reportDir: string, name: string, live: boolean): unknown {
  const value = readLiveData(reportDir)?.[name];
  if (live || !value || typeof value !== "object") return value;
  if (name === "scenarios.json") {
    const report = value as Partial<ScenariosReport>;
    return { ...report, scenarios: (report.scenarios ?? []).map(endScenario) };
  }
  if (name !== "summary.json") return value;
  return { ...value, interrupted: true };
}

/**
 * Nombre d'images du rapport (`countImages`). Comme pour la galerie : le JSON du disque d'abord,
 * sinon celui de `data` (`atlas-data.js` d'une capture en cours ou tuée).
 */
export function reportImages(
  reportDir: string,
  results: readonly PageResult[],
  data: Record<string, unknown> | null = null,
): number {
  const read = (name: string): unknown => {
    const file = path.join(reportDir, name);
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : data?.[name];
  };
  try {
    const scenarios = read("scenarios.json") as Partial<ScenariosReport> | undefined;
    const states = read("states.json") as Partial<StatesJson> | undefined;
    return countImages({ results, scenarios: scenarios?.scenarios, states: states?.items });
  } catch {
    // Fichier cassé : le rapport reste dans la liste, avec ses pages.
    return countImages({ results });
  }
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
