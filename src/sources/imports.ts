import path from "node:path";

/** Fichiers dont les imports sont lus. Les autres (JSON, images) comptent, mais n'importent rien. */
const SCRIPT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".mdx"]);
const STYLE = new Set([".css", ".scss", ".sass", ".less"]);

export const importsFrom = (file: string): "script" | "style" | null => {
  const ext = path.extname(file).toLowerCase();
  return SCRIPT.has(ext) ? "script" : STYLE.has(ext) ? "style" : null;
};

// `import type` et `export type` sont ignorés : un type ne change pas l'image.
const STATIC =
  /\b(?:import|export)\b(?!\s*type\b)\s*(?:[\w$*\s,]*(?:\{[^{}]*\})?[\w$*\s,]*\bfrom\s*)?["']([^"'\n]+)["']/g;
const DYNAMIC = /\b(?:import|require)\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)*(["'`])([^"'`\n]+)\1/g;
const LAZY = /\bimport\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)*(["'`])([^"'`\n]+)\1/g;
/** `import { type A, type B } from "x"` : rien n'est importé pour de vrai. */
const ONLY_TYPES = /^(?:import|export)\s*\{\s*(?:type\s+[\w$\s]+,?\s*)+\}/;
const STYLES = [
  /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g,
  /@(?:use|forward|config|plugin|reference)\s+["']([^"']+)["']/g,
  /\burl\(\s*["']?([^"')]+?)["']?\s*\)/g,
  /\bcomposes:[^;{}]*\bfrom\s+["']([^"']+)["']/g,
];

const staticImports = (source: string) =>
  [...source.matchAll(STATIC)].filter((m) => !ONLY_TYPES.test(m[0])).map((m) => m[1]!);

/** Chemins chargés à la demande seulement (`import()`) : une fenêtre fermée ne les charge pas. */
export function parseLazyImports(file: string, source: string): Set<string> {
  if (importsFrom(file) !== "script") return new Set();
  const always = new Set([
    ...staticImports(source),
    ...[...source.matchAll(DYNAMIC)].filter((m) => m[0].startsWith("require")).map((m) => m[2]!),
  ]);
  return new Set([...source.matchAll(LAZY)].map((m) => m[2]!).filter((s) => !always.has(s)));
}

/**
 * Chemins importés par un fichier, lus en texte (sans l'exécuter ni l'analyser) : le paquet reste
 * sans dépendance. Un import en commentaire compte aussi : une image refaite pour rien vaut mieux
 * qu'une image fausse. Un chemin à trous (`./messages/${locale}.json`) est rendu tel quel.
 */
export function parseImports(file: string, source: string): string[] {
  const kind = importsFrom(file);
  if (kind === "script")
    return [
      ...new Set([...staticImports(source), ...[...source.matchAll(DYNAMIC)].map((m) => m[2]!)]),
    ];
  if (kind !== "style") return [];
  const found = STYLES.flatMap((re) => [...source.matchAll(re)].map((m) => m[1]!));
  return [...new Set(found)]
    .filter((spec) => !/^(?:[a-z][a-z\d+.-]*:|\/|#|var\()/i.test(spec))
    .map((spec) => spec.replace(/[?#].*$/, ""));
}
