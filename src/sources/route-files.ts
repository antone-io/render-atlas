import { readdirSync, type Dirent } from "node:fs";
import path from "node:path";

const special = (name: string) => new RegExp(`^${name}\\.(tsx|ts|jsx|js|mdx)$`);
const PAGE = special("page");
const DEFAULT = special("default");
/** Fichiers posés autour de la page par Next.js. `loading` et `error` ne sont pas sur l'image. */
const WRAPPERS = [special("template"), special("layout")];

/** Dossiers déjà lus pendant une comparaison : cent routes, un seul parcours du disque. */
export type DirCache = Map<string, Dirent[]>;

function list(dir: string, cache: DirCache): Dirent[] {
  let entries = cache.get(dir);
  if (!entries) {
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      entries = [];
    }
    cache.set(dir, entries);
  }
  return entries;
}

type Match = { score: number[]; files: string[] };

/** Ressemblance d'un segment de route avec un dossier : 0 exact, 1 dynamique, null différent. */
function segmentScore(segment: string, dir: string): number | null {
  if (segment === dir) return 0;
  return /^\[[^.[\]]+\]$/.test(dir) ? 1 : null;
}

const better = (a: Match, b: Match | null) => {
  if (!b) return true;
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) {
    const diff = (a.score[i] ?? 0) - (b.score[i] ?? 0);
    if (diff) return diff < 0;
  }
  return false;
};

function find(dir: string, segments: string[], cache: DirCache): Match | null {
  const entries = list(dir, cache);
  const files = entries.filter((e) => !e.isDirectory()).map((e) => e.name);
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);
  let best: Match | null = null;
  const offer = (match: Match | null) => {
    if (match && better(match, best)) best = match;
  };
  const page = files.find((name) => PAGE.test(name));
  if (!segments.length && page) offer({ score: [], files: [path.join(dir, page)] });
  for (const name of dirs) {
    if (/^\(\.|^[_@]/.test(name)) continue;
    const child = path.join(dir, name);
    if (/^\(.*\)$/.test(name)) {
      offer(find(child, segments, cache));
      continue;
    }
    const catchAll = /^\[\[?\.\.\./.test(name);
    const [segment, ...rest] = segments;
    const score = segment === undefined ? null : segmentScore(segment, name);
    if (score !== null) {
      const found = find(child, rest, cache);
      if (found) offer({ score: [score, ...found.score], files: found.files });
    } else if (catchAll && (segments.length || name.startsWith("[["))) {
      const found = find(child, [], cache);
      if (found) offer({ score: [2], files: found.files });
    }
  }
  if (!best) return null;
  const match: Match = best;
  const own = WRAPPERS.flatMap((re) => files.filter((name) => re.test(name)));
  // Emplacements parallèles (`@modal`) : leur page pour cette route, sinon leur `default`.
  const slots = dirs
    .filter((name) => name.startsWith("@"))
    .flatMap((name) => {
      const slot = path.join(dir, name);
      const found = find(slot, segments, cache);
      if (found) return found.files;
      return list(slot, cache)
        .filter((e) => DEFAULT.test(e.name))
        .map((e) => path.join(slot, e.name));
    });
  return {
    score: match.score,
    files: [...match.files, ...slots, ...own.map((name) => path.join(dir, name))],
  };
}

/**
 * Fichiers de Next.js qui dessinent une route : sa page d'abord, puis ses layouts, du plus proche à
 * la racine. Une app rangée sous `[locale]` est comprise. Null : page introuvable.
 */
export function findRouteFiles(
  appDir: string,
  route: string,
  locale: string,
  cache: DirCache = new Map(),
): string[] | null {
  const segments = route.split("/").filter(Boolean);
  const localized = locale === "default" ? null : find(appDir, [locale, ...segments], cache);
  return (localized ?? find(appDir, segments, cache))?.files ?? null;
}
