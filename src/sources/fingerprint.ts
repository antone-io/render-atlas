import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import type { ResolvedConfig } from "../config/load-config.js";
import type { PageSources, SourcesJson } from "../report/sources-types.js";
import { FileHashes, isEnvFile } from "./files.js";
import { importsFrom, parseImports } from "./imports.js";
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

export type Fingerprint = (page: { route: string; locale: string }) => PageSources | null;

/**
 * Empreinte du code d'une page : son fichier, ses layouts et tout ce qu'ils importent. Null sans
 * page trouvée (pas une app Next.js) : son état restera inconnu. Les fichiers déjà lus ne sont relus
 * que s'ils ont changé, donc une page de plus coûte quelques millisecondes.
 */
export function createFingerprint(config: ResolvedConfig): Fingerprint {
  const appDir = findAppDir(config);
  if (!appDir || !config.sources) return () => null;
  const { root } = config;
  const include = config.sources.include ?? [];
  const imports = new Map<string, string[]>();
  const hashes = new FileHashes((file, content) => {
    if (importsFrom(file)) imports.set(file, parseImports(file, content.toString("utf8")));
  });
  const resolver = new ImportResolver(appDir);
  const parts = new UsedParts(root);
  return ({ route, locale }) => {
    const entries = findRouteFiles(appDir, route, locale);
    if (!entries) return null;
    const implicit = IMPLICIT.flatMap((name) =>
      IMPLICIT_EXT.map((ext) => path.join(root, name + ext)).filter(existsSync),
    );
    const queue = [
      ...entries,
      ...implicit,
      ...include.flatMap((name) => filesUnder(path.resolve(root, name))),
    ].filter((file) => !isEnvFile(file));
    const seen = new Set(queue);
    const files: Array<[file: string, hash: string]> = [];
    // En largeur : les fichiers proches de la page d'abord, ce sont les causes les plus parlantes.
    for (let i = 0; i < queue.length; i++) {
      const file = queue[i]!;
      const hash = hashes.get(file);
      if (!hash) continue;
      files.push([path.relative(root, file).split(path.sep).join("/"), hash]);
      for (const spec of imports.get(file) ?? [])
        for (const target of resolver.resolve(file, spec, locale))
          if (!seen.has(target)) {
            seen.add(target);
            queue.push(target);
          }
    }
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
