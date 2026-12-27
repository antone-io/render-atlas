/**
 * Noms cités par un script : classes, variables CSS, clés de traduction. Lus en texte, sans l'analyser :
 * un nom en commentaire compte aussi. Mieux vaut un nom en trop qu'un changement manqué.
 */
export type Uses = {
  /** Mots du fichier : `btn-primary`, `--bg-primary`, `bg-brand`. */
  words: Set<string>;
  /** Textes entre guillemets qui peuvent être une clé : `comments`, `comments.title`. */
  strings: Set<string>;
  /** Débuts de noms composés (`btn-${size}`, `status.${id}`) et fins (`${id}.title`). */
  prefixes: Set<string>;
  suffixes: Set<string>;
  /** Groupes de textes lus en entier : `t.raw("steps")`, ou clé inconnue ici (`t(item.label)`). */
  groups: Set<string>;
};

export const noUses = (): Uses => ({
  words: new Set(),
  strings: new Set(),
  prefixes: new Set(),
  suffixes: new Set(),
  groups: new Set(),
});

const WORD = /-*[A-Za-z_][\w-]*/g;

/** Mots d'un texte. `animate-[column-in_1s]` : `_` sépare aussi des mots dans une classe Tailwind. */
export function addWords(text: string, words: Set<string>): void {
  for (const [word] of text.matchAll(WORD)) {
    words.add(word);
    if (word.includes("_")) for (const part of word.split("_")) if (part) words.add(part);
  }
}

// i18next sépare le groupe de la clé par `:`.
const key = (text: string) => text.replaceAll(":", ".");

const NAMESPACE =
  /(?:Translations?|\buseT)(?:<[^>()]*>)?\(\s*(?:\{[^}]*?namespace:\s*)?["'`]([\w.:-]+)["'`]/g;
/** Nom donné à la fonction de traduction : `const translate = useTranslations()`. */
const TRANSLATOR = /\b([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:use|get)Translations?\b/g;
/**
 * Clé calculée : `t(item.label)`, `t(`${id}Title`)`. Elle peut venir d'une API : tout le groupe
 * compte. Un choix entre deux textes (`t(open ? "a" : "b")`) n'en est pas une.
 */
const computed = (names: string[]) =>
  new RegExp(
    `(?<![\\w$.])(?:${names.join("|")})(?:\\.(?:rich|markup|raw|has))?\\(\\s*` +
      "(?![\"')]|`[^$]|[^()\"'`?]*\\?\\s*[\"'][^\"']*[\"']\\s*:\\s*[\"'])",
  );
/** `status.${done ? "done" : "open"}` : deux noms connus, pas un nom composé. */
const CHOICE = /\$\{[^{}`"']*\?\s*["']([\w.:-]*)["']\s*:\s*["']([\w.:-]*)["']\s*\}/g;

export function parseUses(code: string): Uses {
  const uses = noUses();
  const source = code.replace(
    /([\w.:-]*)\$\{[^{}`"']*\?\s*["'][\w.:-]*["']\s*:\s*["'][\w.:-]*["']\s*\}([\w.:-]*)/g,
    (text, before: string, after: string) => {
      const names = [...text.matchAll(CHOICE)].flatMap((m) => [m[1]!, m[2]!]);
      return names.map((name) => `${before}${name}${after}`).join("` `");
    },
  );
  addWords(source, uses.words);
  for (const m of source.matchAll(/["'`]([\w-]+(?:[.:][\w-]+)*)["'`]/g))
    uses.strings.add(key(m[1]!));
  // `btn-${size}`, ou `"btn-" + size`.
  for (const m of source.matchAll(/([A-Za-z_][\w.:-]*)(?:\$\{|["'`]\s*\+)/g))
    if (m[1]!.length > 2) uses.prefixes.add(key(m[1]!));
  for (const m of source.matchAll(/`\$\{[^}`]*\}(\.[\w.-]+)`/g)) uses.suffixes.add(m[1]!);
  for (const m of source.matchAll(/\.raw\(\s*["'`]([\w.:-]+)["'`]/g)) uses.groups.add(key(m[1]!));
  const names = [...source.matchAll(TRANSLATOR)].map((m) => m[1]!.replaceAll("$", "\\$"));
  if (computed(["t(?:[A-Z]\\w*)?", ...names]).test(source))
    for (const m of source.matchAll(NAMESPACE)) uses.groups.add(key(m[1]!));
  return uses;
}

/** Noms cités par une page : ceux de tous ses scripts. */
export function mergeUses(all: Iterable<Uses>): Uses {
  const out = noUses();
  for (const uses of all)
    for (const field of Object.keys(out) as Array<keyof Uses>)
      for (const value of uses[field]) out[field].add(value);
  return out;
}
