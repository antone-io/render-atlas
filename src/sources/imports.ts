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
const STYLES = [
  /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g,
  /@(?:use|forward|config|plugin|reference)\s+["']([^"']+)["']/g,
  /\burl\(\s*["']?([^"')]+?)["']?\s*\)/g,
  /\bcomposes:[^;{}]*\bfrom\s+["']([^"']+)["']/g,
];

/**
 * Chemins importés par un fichier, lus en texte (sans l'exécuter ni l'analyser) : le paquet reste
 * sans dépendance. Un import en commentaire compte aussi : une image refaite pour rien vaut mieux
 * qu'une image fausse. Un chemin à trous (`./messages/${locale}.json`) est rendu tel quel.
 */
export function parseImports(file: string, source: string): string[] {
  const kind = importsFrom(file);
  if (kind === "script")
    return [
      ...new Set([
        ...[...source.matchAll(STATIC)].map((m) => m[1]!),
        ...[...source.matchAll(DYNAMIC)].map((m) => m[2]!),
      ]),
    ];
  if (kind !== "style") return [];
  const found = STYLES.flatMap((re) => [...source.matchAll(re)].map((m) => m[1]!));
  return [...new Set(found)]
    .filter((spec) => !/^(?:[a-z][a-z\d+.-]*:|\/|#|var\()/i.test(spec))
    .map((spec) => spec.replace(/[?#].*$/, ""));
}
