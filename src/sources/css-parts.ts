import { addWords, type Uses } from "./uses.js";

/**
 * Morceau d'une feuille de style : une règle, une variable ou une animation. Sans condition
 * (`button`, `@font-face`) : il compte pour toutes les pages.
 */
export type CssPart = {
  text: string;
  /** Classes et ids demandés par chaque sélecteur de la liste : un sélecteur complet suffit. */
  selectors?: string[][];
  /** Variable CSS définie ici. `theme` : Tailwind en fait aussi des classes (`--color-x` → `bg-x`). */
  variable?: string;
  theme?: boolean;
  keyframes?: string;
  /** `@utility` ou `@custom-variant` de Tailwind, `*` retiré. */
  utility?: string;
  /** Chemin de `@import "./autre.css"` : la feuille importée compte à sa place. */
  imports?: string;
};

type Block = { prelude: string; body: string | null };

const withoutComments = (css: string) =>
  css.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\*[\s\S]*?\*\//g, "$1");

/** Blocs et déclarations d'un niveau. Null si les accolades ne se ferment pas. */
function blocksOf(css: string): Block[] | null {
  const out: Block[] = [];
  let start = 0;
  let open = -1;
  let depth = 0;
  let parens = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === "\\") i++;
    else if (c === '"' || c === "'") {
      for (i++; i < css.length && css[i] !== c; i++) if (css[i] === "\\") i++;
    } else if (c === "(") parens++;
    else if (c === ")") parens = Math.max(0, parens - 1);
    else if (parens) continue;
    else if (c === "{") {
      if (!depth++) open = i;
    } else if (c === "}") {
      if (--depth < 0) return null;
      if (!depth) {
        out.push({ prelude: css.slice(start, open).trim(), body: css.slice(open + 1, i) });
        start = i + 1;
      }
    } else if (c === ";" && !depth) {
      const prelude = css.slice(start, i).trim();
      if (prelude) out.push({ prelude, body: null });
      start = i + 1;
    }
  }
  if (depth || parens) return null;
  const rest = css.slice(start).trim();
  if (rest) out.push({ prelude: rest, body: null });
  return out;
}

/** `text` coupé à ses virgules, hors parenthèses. */
function alternatives(text: string): string[] {
  const out = [""];
  let depth = 0;
  for (const c of text) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && !depth) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}

/** Classes et ids qu'un sélecteur demande. Ceux de `:not()`, `:is()`… ne sont pas demandés. */
function namesOf(selector: string): string[] {
  let bare = selector.replace(/\[[^\]]*\]/g, "");
  for (let before = ""; before !== bare;) {
    before = bare;
    bare = bare.replace(/\([^()]*\)/g, "");
  }
  // `.md\:w-1\.5` : mêmes morceaux que les mots lus dans le code (`md`, `w-1`).
  return [...bare.matchAll(/[.#](-*[A-Za-z_](?:\\.|[\w-])*)/g)].flatMap((m) =>
    m[1]!
      .replace(/\\/g, "")
      .split(/[^\w-]+/)
      .filter((name) => /^-*[A-Za-z_]/.test(name)),
  );
}

const GROUPS = /^@(?:media|supports|container|layer|scope|starting-style)\b/;
const THEME = /^@theme\b/;

/** Coupe une feuille en morceaux. Null si elle n'est pas lisible : elle compte alors en entier. */
export function cssParts(source: string): CssPart[] | null {
  const parts: CssPart[] = [];
  const read = (css: string, around: string): boolean => {
    const blocks = blocksOf(css);
    if (!blocks) return false;
    for (const { prelude, body } of blocks) {
      const text = `${around}${prelude}`;
      const utility = /^@(?:utility|custom-variant)\s+([\w-]+)/.exec(prelude)?.[1];
      if (body === null) {
        const imports = around ? undefined : /^@import ["'](\.[^"']+\.css)["']$/.exec(prelude)?.[1];
        parts.push({ text, utility, imports });
        continue;
      }
      if (GROUPS.test(prelude)) {
        if (!read(body, `${text}{`)) return false;
        continue;
      }
      const keyframes = /^@(?:-\w+-)?keyframes\s+["']?([\w-]+)/.exec(prelude)?.[1];
      const property = /^@property\s+(--[\w-]+)/.exec(prelude)?.[1];
      const theme = THEME.test(prelude);
      if (keyframes || utility || property || (prelude.startsWith("@") && !theme)) {
        parts.push({ text: `${text}{${body}}`, keyframes, utility, variable: property });
        continue;
      }
      const needs = theme ? [] : alternatives(prelude).map(namesOf);
      const selectors = needs.length && needs.every((names) => names.length) ? needs : undefined;
      const inner = blocksOf(body);
      if (!inner) return false;
      // Une variable à la fois : `:root` et `@theme` en ont des centaines, une page en lit quelques-unes.
      const own: string[] = [];
      for (const block of inner) {
        const variable =
          block.body === null ? /^(--[\w-]+)\s*:/.exec(block.prelude)?.[1] : undefined;
        if (variable) parts.push({ text: `${text}{${block.prelude}}`, selectors, variable, theme });
        else if (theme && block.body !== null) {
          if (!read(`${block.prelude}{${block.body}}`, `${text}{`)) return false;
        } else own.push(block.body === null ? block.prelude : `${block.prelude}{${block.body}}`);
      }
      if (own.length) parts.push({ text: `${text}{${own.join(";")}}`, selectors });
    }
    return true;
  };
  return read(withoutComments(source).replace(/\s+/g, " "), "") ? parts : null;
}

/** Espaces de noms de Tailwind, certains en deux mots : `--font-weight-bold` donne `font-bold`. */
const THEME_NAME =
  /^--(?:[a-z]+-color|font-weight|inset-shadow|drop-shadow|text-shadow|[a-z\d]+)-(.+?)(?:--.*)?$/;

/** Noms que des classes Tailwind lisent dans le thème : `bg-brand-light` → `brand-light`, `light`. */
function addTails(words: Iterable<string>, tails: Set<string>): void {
  for (const word of words)
    for (let at = word.indexOf("-", 1); at > 0; at = word.indexOf("-", at + 1))
      tails.add(word.slice(at + 1));
}

/**
 * Morceaux qu'une page utilise, de toutes ses feuilles à la fois : une règle de l'une lit les
 * variables et les animations des autres. `packages` : paquets importés, dont les classes ne sont pas
 * dans le code du projet (`.recharts-surface`).
 */
export function usedCss(
  sheets: CssPart[][],
  uses: Uses,
  packages: ReadonlySet<string>,
): Set<CssPart> {
  const used = new Set<CssPart>();
  const words = new Set(uses.words);
  const tails = new Set<string>();
  addTails(words, tails);
  // `btn-${size}` et `"btn-" + size` : le nom complet n'est écrit nulle part.
  const prefixes = [...uses.prefixes].filter((p) => /[A-Za-z]{2}[-_]+$/.test(p));
  const isComposed = (name: string) => prefixes.some((prefix) => name.startsWith(prefix));
  const ofPackage = (name: string) => packages.has(name.split(/[-_]/)[0]!);
  const cited = (name: string) => words.has(name) || isComposed(name);
  // Une classe d'un paquet suffit : il pose aussi les autres (`.monaco-editor .find-widget`).
  const isDrawn = (names: string[]) => names.every(cited) || names.some(ofPackage);
  const isUsed = (part: CssPart) => {
    if (part.selectors && !part.selectors.some(isDrawn)) return false;
    if (part.keyframes) return words.has(part.keyframes) || isComposed(part.keyframes);
    // `group-pressed:` : la variante `pressed` posée sur un parent, gardée dans `tails`.
    if (part.utility)
      return part.utility.endsWith("-")
        ? [...words].some((word) => word.startsWith(part.utility!))
        : words.has(part.utility) || tails.has(part.utility);
    if (!part.variable || words.has(part.variable)) return true;
    // `var(--tone-${name})` : préfixe lu avec ou sans ses tirets.
    if (isComposed(part.variable) || isComposed(part.variable.slice(2))) return true;
    if (!part.theme) return false;
    // Lues par les styles de base de Tailwind, sans classe.
    if (/^--(?:default-|font-(?:sans|mono)$)/.test(part.variable)) return true;
    const tail = THEME_NAME.exec(part.variable)?.[1];
    // Points de rupture (`md:`) et valeurs de base (`--spacing`) : toutes les classes en dépendent.
    return !tail || part.variable.startsWith("--breakpoint-") || tails.has(tail) || words.has(tail);
  };
  let left = sheets.flat();
  for (let found = true; found;) {
    found = false;
    left = left.filter((part) => {
      if (!isUsed(part)) return true;
      used.add(part);
      const more = new Set<string>();
      addWords(part.text, more);
      addTails(more, tails);
      for (const word of more) words.add(word);
      found = true;
      return false;
    });
  }
  return used;
}
