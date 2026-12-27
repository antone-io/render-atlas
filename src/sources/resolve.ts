import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

import { importsFrom } from "./imports.js";

const EXTENSIONS = [
  ...[".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs", ".mts", ".cts"],
  ...[".json", ".mdx", ".css", ".scss", ".sass", ".less"],
];

const isFile = (file: string) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

/** Fichier d'un chemin sans extension : lui-même, `.tsx`…, `/index.tsx`…, ou `.ts` écrit `.js`. */
function onDisk(base: string): string | null {
  if (isFile(base)) return base;
  for (const ext of EXTENSIONS) if (isFile(base + ext)) return base + ext;
  for (const ext of EXTENSIONS) {
    const index = path.join(base, `index${ext}`);
    if (isFile(index)) return index;
  }
  const js = /\.(m|c)?jsx?$/.exec(base);
  if (js) {
    const bare = base.slice(0, js.index);
    for (const ext of [`.${js[1] ?? ""}ts`, ".tsx"]) if (isFile(bare + ext)) return bare + ext;
  }
  // Sass : `@use "./colors"` lit `_colors.scss`.
  const partial = path.join(path.dirname(base), `_${path.basename(base)}`);
  for (const ext of ["", ".scss", ".sass"]) if (isFile(partial + ext)) return partial + ext;
  return null;
}

/** JSON avec commentaires et virgules finales (`tsconfig.json`). */
function readJsonc(file: string): Record<string, unknown> | null {
  try {
    const text = readFileSync(file, "utf8")
      .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "$1")
      .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, "$1");
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

type Alias = { prefix: string; suffix: string; targets: string[] };
type Paths = { aliases: Alias[]; baseUrl: string | null };

function readPaths(file: string, depth = 0): Paths {
  const json = readJsonc(file);
  if (!json || depth > 5) return { aliases: [], baseUrl: null };
  const dir = path.dirname(file);
  const options = (json.compilerOptions ?? {}) as {
    baseUrl?: string;
    paths?: Record<string, string[]>;
  };
  let base: Paths = { aliases: [], baseUrl: null };
  for (const parent of [json.extends ?? []].flat() as string[]) {
    if (!parent.startsWith(".")) continue;
    const at = path.resolve(dir, parent);
    base = readPaths(isFile(at) ? at : `${at}.json`, depth + 1);
  }
  const baseUrl = options.baseUrl ? path.resolve(dir, options.baseUrl) : base.baseUrl;
  if (!options.paths) return { aliases: base.aliases, baseUrl };
  const aliases = Object.entries(options.paths).map(([pattern, targets]): Alias => {
    const [prefix, suffix] = pattern.split("*") as [string, string | undefined];
    return {
      prefix,
      // Sans `*` : le nom exact.
      suffix: suffix ?? "\0",
      targets: targets.map((t) => path.resolve(baseUrl ?? dir, t)),
    };
  });
  // Le préfixe le plus long gagne, comme TypeScript : `@/features/*` avant `@/*`.
  return { aliases: aliases.sort((a, b) => b.prefix.length - a.prefix.length), baseUrl };
}

/** `tsconfig.json` ou `jsconfig.json` le plus proche, en remontant depuis `dir`. */
function findPaths(dir: string): Paths {
  for (let at = dir; ; at = path.dirname(at)) {
    for (const name of ["tsconfig.json", "jsconfig.json"])
      if (isFile(path.join(at, name))) return readPaths(path.join(at, name));
    if (path.dirname(at) === at) return { aliases: [], baseUrl: null };
  }
}

/** Entrée d'un paquet du dépôt (workspace) : premier fichier existant de `exports`, puis `main`. */
function packageEntry(dir: string, sub: string): string | null {
  const json = readJsonc(path.join(dir, "package.json")) ?? {};
  const exported = json.exports as Record<string, unknown> | string | undefined;
  const key = sub ? `./${sub}` : ".";
  const entry =
    typeof exported === "object" && exported && key in exported
      ? exported[key]
      : sub
        ? undefined
        : exported;
  const strings = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : value && typeof value === "object"
        ? Object.values(value).flatMap(strings)
        : [];
  const candidates = [...strings(entry), ...(sub ? [sub] : strings([json.module, json.main]))];
  for (const candidate of [...candidates, ...(sub ? [] : ["index", "src/index"])]) {
    const file = onDisk(path.resolve(dir, candidate));
    if (file && !file.endsWith(".d.ts")) return file;
  }
  return null;
}

/** Retrouve les fichiers importés : chemins relatifs, alias de `tsconfig.json`, paquets. */
export class ImportResolver {
  private paths: Paths;
  private known = new Map<string, string[]>();

  constructor(from: string) {
    this.paths = findPaths(from);
  }

  /** Fichiers désignés par `spec` dans `file`. Vide : introuvable (module de Node, fichier absent). */
  resolve(file: string, spec: string, locale: string): string[] {
    const dir = path.dirname(file);
    const key = `${dir}\0${spec}\0${spec.includes("${") ? locale : ""}`;
    const before = this.known.get(key);
    // Cible supprimée ou déplacée depuis : cherchée de nouveau.
    if (before?.length && before.every(existsSync)) return before;
    const found = spec.includes("${")
      ? this.matching(dir, spec, locale)
      : [this.one(dir, spec, importsFrom(file) === "style")].filter((f) => f !== null);
    this.known.set(key, found);
    return found;
  }

  private bases(dir: string, spec: string): string[] {
    if (/^\.{1,2}(\/|$)/.test(spec)) return [path.resolve(dir, spec)];
    if (path.isAbsolute(spec)) return [];
    for (const { prefix, suffix, targets } of this.paths.aliases) {
      if (suffix === "\0") {
        if (spec === prefix) return targets;
      } else if (spec.startsWith(prefix) && spec.endsWith(suffix)) {
        const rest = spec.slice(prefix.length, spec.length - suffix.length);
        return targets.map((t) => t.replace("*", () => rest));
      }
    }
    return this.paths.baseUrl ? [path.join(this.paths.baseUrl, spec)] : [];
  }

  private one(dir: string, spec: string, style: boolean): string | null {
    // CSS : `@import "theme.css"` est d'abord un fichier voisin.
    const bases = [...this.bases(dir, spec), ...(style ? [path.resolve(dir, spec)] : [])];
    for (const base of bases) {
      const file = onDisk(base);
      if (file) return file.endsWith(".d.ts") ? null : file;
    }
    return /^\.|^node:/.test(spec) ? null : this.fromPackage(dir, spec);
  }

  /**
   * Paquet installé : son `package.json`, donc sa version. Paquet du dépôt (lien de workspace) :
   * son vrai fichier, suivi comme le reste du code.
   */
  private fromPackage(dir: string, spec: string): string | null {
    const [, name, sub = ""] = /^((?:@[^/]+\/)?[^/]+)(?:\/(.*))?$/.exec(spec) ?? [];
    if (!name) return null;
    for (let at = dir; ; at = path.dirname(at)) {
      const installed = path.join(at, "node_modules", name);
      const manifest = path.join(installed, "package.json");
      if (isFile(manifest)) {
        const real = realpathSync(installed);
        if (real.split(path.sep).includes("node_modules")) return manifest;
        return packageEntry(real, sub) ?? path.join(real, "package.json");
      }
      if (path.dirname(at) === at) return null;
    }
  }

  /** `./messages/${locale}.json` : le fichier de la langue s'il existe, sinon tous ceux du motif. */
  private matching(dir: string, spec: string, locale: string): string[] {
    const own = this.one(dir, spec.replace(/\$\{[^}]*\}/g, locale), false);
    if (own) return [own];
    const [folder, ...rest] = [path.posix.dirname(spec), path.posix.basename(spec)];
    // Dossier inconnu à l'avance : trop large pour être utile.
    if (folder.includes("${") || !rest[0]!.includes("${")) return [];
    const parts = rest[0]!
      .split(/\$\{[^}]*\}/)
      .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(`^${parts.join(".*")}(\\.[a-z]+)?$`);
    return this.bases(dir, folder).flatMap((base) => {
      try {
        return readdirSync(base)
          .filter((name) => pattern.test(name))
          .map((name) => path.join(base, name))
          .filter(isFile)
          .sort();
      } catch {
        return [];
      }
    });
  }
}
