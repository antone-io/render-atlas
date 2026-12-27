import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import type { ResolvedConfig } from "../config/load-config.js";
import type { PageSources, SourcesJson } from "../report/sources-types.js";
import { FileHashes, isEnvFile } from "./files.js";
import { importsFrom, parseImports, parseLazyImports } from "./imports.js";
import { ImportResolver } from "./resolve.js";
import { findRouteFiles } from "./route-files.js";
import { UsedParts } from "./used.js";

/** Lus par Next.js ou next-intl sans import : textes traduits, thème Tailwind, composants MDX. */
const IMPLICIT = [
  "src/i18n/request",
  "i18n/request",
  "tailwind.config",
  "src/mdx-components",
  "mdx-components",
];
const IMPLICIT_EXT = [".ts", ".tsx", ".js", ".mjs", ".cjs"];

/** Dossiers jamais parcourus par `sources.include`. */
const SKIPPED = new Set(["node_modules", ".git", ".next", "dist", "build"]);

function filesUnder(target: string): string[] {
  try {
    if (statSync(target).isFile()) return [target];
    return readdirSync(target, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap((entry) => {
        if (entry.isDirectory() && SKIPPED.has(entry.name)) return [];
        return entry.isDirectory() || entry.isFile()
          ? filesUnder(path.join(target, entry.name))
          : [];
      });
  } catch {
    return [];
  }
}

/** Dossier `app/` du projet : celui de la config, sinon `src/app`, sinon `app`. Null si aucun. */
export function findAppDir(config: Pick<ResolvedConfig, "root" | "sources">): string | null {
  if (!config.sources) return null;
  const names = config.sources.appDir ? [config.sources.appDir] : ["src/app", "app"];
  return (
    names.map((name) => path.resolve(config.root, name)).find((dir) => existsSync(dir)) ?? null
  );
}

type Node = { hash: string; targets: Array<{ file: string; lazy: boolean }> };
type Graph = { start: string[]; nodes: Map<string, Node> };

/** Code d'une page, lu avant son ouverture. */
export type PageCode = PageSources & {
  graph: Graph;
  /**
   * Le même, sans les `import()` que la page n'a jamais chargés (fenêtre restée fermée).
   * `modules` : fichiers chargés par le navigateur, null si on ne sait pas. `shown` : code de la
   * page montrée après une redirection.
   */
  loaded: (modules: ReadonlySet<string> | null, shown?: PageCode | null) => PageSources;
};

/** `since` : date (ms) après laquelle un fichier modifié n'est peut-être pas celui de l'image. */
export type Fingerprint = (
  page: { route: string; locale: string },
  since?: number,
) => PageCode | null;

/**
 * Empreinte du code d'une page : son fichier, ses layouts et tout ce qu'ils importent. Null sans
 * page trouvée (pas une app Next.js) : son état restera inconnu. Les fichiers déjà lus ne sont relus
 * que s'ils ont changé, donc une page de plus coûte quelques millisecondes.
 */
export function createFingerprint(config: ResolvedConfig): Fingerprint {
  const appDir = findAppDir(config);
  if (!appDir || !config.sources) return () => null;
  const { root } = config;
  // Dossier de Next.js : les chemins des modules du navigateur en partent.
  const parent = path.dirname(appDir);
  const nextRoot = path.basename(parent) === "src" ? path.dirname(parent) : parent;
  const include = config.sources.include ?? [];
  const imports = new Map<string, { all: string[]; lazy: Set<string> }>();
  const hashes = new FileHashes((file, content) => {
    if (!importsFrom(file)) return;
    const text = content.toString("utf8");
    imports.set(file, { all: parseImports(file, text), lazy: parseLazyImports(file, text) });
  });
  const resolver = new ImportResolver(appDir);
  const parts = new UsedParts(root);

  /** Fichiers atteints depuis `start`. En largeur : les plus proches de la page, causes parlantes. */
  const reach = (start: string[], next: (file: string) => string[]): string[] => {
    const seen = new Set(start);
    for (const file of seen) for (const target of next(file)) seen.add(target);
    return [...seen];
  };

  const sourcesFrom = (
    { route, locale }: { route: string; locale: string },
    graph: Graph,
    modules: ReadonlySet<string> | null,
  ): PageSources => {
    const known = modules && new Set([...modules].map((file) => path.resolve(nextRoot, file)));
    // Un `import()` lu par le serveur (textes de la langue) n'est pas dans le navigateur : il compte.
    const isUnused = (file: string, target: string) =>
      known && known.has(file) && importsFrom(target) === "script" && !known.has(target);
    const files = reach(graph.start, (file) =>
      (graph.nodes.get(file)?.targets ?? [])
        .filter((target) => !(target.lazy && isUnused(file, target.file)))
        .map((target) => target.file),
    ).flatMap((file): Array<[file: string, hash: string]> => {
      const hash = graph.nodes.get(file)?.hash;
      return hash ? [[path.relative(root, file).split(path.sep).join("/"), hash]] : [];
    });
    const used = parts.of(files, locale);
    return {
      route,
      locale,
      files: files.map(([file, hash]) => {
        const part = used.get(file);
        return part ? [file, hash, part] : [file, hash];
      }),
    };
  };

  return ({ route, locale }, since = Infinity) => {
    const entries = findRouteFiles(appDir, route, locale);
    if (!entries) return null;
    const implicit = IMPLICIT.flatMap((name) =>
      IMPLICIT_EXT.map((ext) => path.join(root, name + ext)).filter(existsSync),
    );
    const start = [
      ...entries,
      ...implicit,
      ...include.flatMap((name) => filesUnder(path.resolve(root, name))),
    ].filter((file) => !isEnvFile(file));
    const nodes = new Map<string, Node>();
    reach(start, (file) => {
      const hash = hashes.get(file);
      if (!hash) return [];
      const { all, lazy } = imports.get(file) ?? { all: [], lazy: new Set<string>() };
      const targets = all.flatMap((spec) =>
        resolver
          .resolve(file, spec, locale)
          .map((target) => ({ file: target, lazy: lazy.has(spec) })),
      );
      // Empreinte qui ne sera jamais retrouvée : l'image est obsolète, par prudence.
      nodes.set(file, { hash: changedSince(file, since) ? "changed" : hash, targets });
      return targets.map((target) => target.file);
    });
    const graph: Graph = { start, nodes };
    return {
      ...sourcesFrom({ route, locale }, graph, null),
      graph,
      loaded: (modules, shown) => {
        const other = shown?.graph;
        const both = other
          ? {
              start: [...start, ...other.start],
              // Les empreintes lues avant l'ouverture de la page gagnent.
              nodes: new Map([...other.nodes, ...nodes]),
            }
          : graph;
        return sourcesFrom({ route, locale }, both, modules);
      },
    };
  };
}

function changedSince(file: string, since: number): boolean {
  if (since === Infinity) return false;
  const { mtimeMs, ctimeMs } = statSync(file);
  return Math.max(mtimeMs, ctimeMs) >= since;
}

/** `sources.json` : chaque fichier et chaque liste écrits une seule fois. */
export function toSourcesJson(
  pages: Map<string, PageSources>,
  at: { root: string; appDir: string },
): SourcesJson {
  const files: SourcesJson["files"] = [];
  const fileIndex = new Map<string, number>();
  const sets: number[][] = [];
  const setIndex = new Map<string, number>();
  const indexOf = <T>(index: Map<string, number>, list: T[], key: string, value: T) => {
    let at = index.get(key);
    if (at === undefined) index.set(key, (at = list.push(value) - 1));
    return at;
  };
  const out: SourcesJson["pages"] = {};
  for (const [id, page] of pages) {
    const set = page.files.map((f) => indexOf(fileIndex, files, f.join("\0"), f));
    out[id] = {
      route: page.route,
      locale: page.locale,
      set: indexOf(setIndex, sets, set.join(","), set),
    };
  }
  return { version: 1, ...at, files, sets, pages: out };
}

/** Inverse de `toSourcesJson` : pour réécrire une partie des pages. */
export function fromSourcesJson(json: SourcesJson): Map<string, PageSources> {
  return new Map(
    Object.entries(json.pages).map(([id, { route, locale, set }]) => [
      id,
      { route, locale, files: (json.sets[set] ?? []).map((i) => json.files[i]!) },
    ]),
  );
}
