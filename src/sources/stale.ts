import { readFileSync, statSync } from "node:fs";
import path from "node:path";

import { shownIn, type Shown } from "../report/shown.js";
import type { SourcesJson } from "../report/sources-types.js";
import type { SourceChange, StaleReport } from "../report/stale-types.js";
import { undoState } from "../report/undo.js";
import { FileHashes } from "./files.js";
import { findRouteFiles, type DirCache } from "./route-files.js";
import { UsedParts } from "./used.js";

export const SOURCES_FILE = "sources.json";

/** Fichiers nommés pour une page, et causes communes : la galerie dit « and N more ». */
const MAX_CHANGES = 6;
const MAX_CAUSES = 5;

/** `sources.json` d'un rapport, null s'il manque ou si une autre version l'a écrit. */
export function readSources(reportDir: string): SourcesJson | null {
  try {
    const json = JSON.parse(
      readFileSync(path.join(reportDir, SOURCES_FILE), "utf8"),
    ) as SourcesJson;
    const valid =
      json.version === 1 && Array.isArray(json.files) && Array.isArray(json.sets) && json.pages;
    return valid ? json : null;
  } catch {
    return null;
  }
}

const stampOf = (file: string): number | null => {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return null;
  }
};

// Empreintes gardées d'une demande à l'autre : seuls les fichiers touchés sont relus.
const hashes = new FileHashes();
const usedParts = new Map<string, UsedParts>();
const parsed = new Map<string, { stamp: number; json: SourcesJson | null }>();

function sourcesOf(reportDir: string): SourcesJson | null {
  const stamp = stampOf(path.join(reportDir, SOURCES_FILE));
  if (stamp === null) return null;
  const known = parsed.get(reportDir);
  if (known?.stamp === stamp) return known.json;
  const json = readSources(reportDir);
  parsed.set(reportDir, { stamp, json });
  return json;
}

const readJson = (file: string) => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as never;
  } catch {
    return null;
  }
};

const shownBy = new Map<string, { stamp: string; shown: Shown }>();

/** Relu seulement quand un des trois fichiers change : la galerie demande sans arrêt. */
function shownOf(reportDir: string): Shown {
  const files = ["states.json", "scenarios.json", "summary.json"].map((name) =>
    path.join(reportDir, name),
  );
  const stamp = files.map(stampOf).join("|");
  const known = shownBy.get(reportDir);
  if (known?.stamp === stamp) return known.shown;
  const shown = shownIn(readJson(files[0]!), readJson(files[1]!), readJson(files[2]!));
  shownBy.set(reportDir, { stamp, shown });
  return shown;
}

/**
 * Compare le code actuel à celui de chaque capture, par contenu : un fichier modifié sans commit
 * compte, un fichier remis comme avant ne compte plus. Un layout ajouté depuis compte aussi. D'une
 * feuille de style ou de textes traduits, seule compte la partie que la page utilise.
 */
export function staleReport(reportDir: string): StaleReport {
  const report: StaleReport = {
    version: 1,
    report: path.basename(reportDir),
    revision: stampOf(path.join(reportDir, "summary.json")),
    pages: {},
    causes: [],
    history: undoState(reportDir),
    shown: shownOf(reportDir),
  };
  const json = sourcesOf(reportDir);
  if (!json) return report;
  const root = path.resolve(reportDir, json.root);
  const appDir = path.resolve(root, json.appDir);
  // Projet déplacé, ou rapport copié sur une autre machine : rien à comparer, donc rien à dire.
  if (stampOf(appDir) === null) return report;
  const now = json.files.map(([file]) => hashes.get(path.join(root, file)));
  const changes = json.files.map(([file, hash], i): SourceChange | null =>
    now[i] === hash ? null : { file, change: now[i] === null ? "deleted" : "changed" },
  );
  let parts = usedParts.get(root);
  if (!parts) usedParts.set(root, (parts = new UsedParts(root)));
  /** Fichiers changés pour une page. Un fichier partagé changé ailleurs que dans sa partie : non. */
  const changesOf = (set: number[], locale: string): SourceChange[] => {
    let used: Map<string, string> | undefined;
    return set.flatMap((i) => {
      const change = changes[i];
      if (!change) return [];
      const [file, , before] = json.files[i]!;
      if (!before || change.change === "deleted") return change;
      used ??= parts.of(
        set.flatMap((k) => (now[k] ? [[json.files[k]![0], now[k]] as const] : [])),
        locale,
      );
      return used.get(file) === before ? [] : change;
    });
  };
  const dirs: DirCache = new Map();
  const routes = new Map<string, string[]>();
  const routeFiles = (route: string, locale: string) => {
    const key = `${locale}\0${route}`;
    if (!routes.has(key))
      routes.set(
        key,
        (findRouteFiles(appDir, route, locale, dirs) ?? []).map((f) =>
          path.relative(root, f).split(path.sep).join("/"),
        ),
      );
    return routes.get(key)!;
  };
  const bySet = new Map<string, SourceChange[]>();
  const causes = new Map<string, SourceChange & { pages: number }>();
  for (const [id, { route, locale, set }] of Object.entries(json.pages)) {
    const key = `${set}\0${locale}\0${route}`;
    let list = bySet.get(key);
    if (!list) {
      const known = json.sets[set] ?? [];
      const names = new Set(known.map((i) => json.files[i]?.[0]));
      list = [
        ...changesOf(known, locale),
        ...routeFiles(route, locale)
          .filter((file) => !names.has(file))
          .map((file) => ({ file, change: "added" as const })),
      ];
      bySet.set(key, list);
    }
    report.pages[id] = { total: list.length, changes: list.slice(0, MAX_CHANGES) };
    for (const change of list) {
      const cause = causes.get(change.file);
      if (cause) cause.pages++;
      else causes.set(change.file, { ...change, pages: 1 });
    }
  }
  report.causes = [...causes.values()].sort((a, b) => b.pages - a.pages).slice(0, MAX_CAUSES);
  return report;
}

/** Pages d'un rapport dont le code a changé depuis leur capture. */
export function stalePages(reportDir: string): string[] {
  return Object.entries(staleReport(reportDir).pages)
    .filter(([, page]) => page.total > 0)
    .map(([id]) => id);
}
