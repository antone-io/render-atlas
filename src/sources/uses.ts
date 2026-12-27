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

const NAMESPACE = /Translations?\(\s*(?:\{[^}]*?namespace:\s*)?["'`]([\w.:-]+)["'`]/g;
/** Clé calculée : `t(item.label)`, `t(`${id}`)`. Elle peut venir d'une API : tout le groupe compte. */
const COMPUTED =
  /\bt(?:[A-Z]\w*)?(?:\.(?:rich|markup|raw|has))?\(\s*(?:[A-Za-z_$][\w$.?[\]]*\s*[,)]|`\$\{[^}`]*\}`)/;

export function parseUses(source: string): Uses {
  const uses = noUses();
  addWords(source, uses.words);
  for (const m of source.matchAll(/["'`]([\w-]+(?:[.:][\w-]+)*)["'`]/g))
    uses.strings.add(key(m[1]!));
  // `btn-${size}`, ou `"btn-" + size`.
  for (const m of source.matchAll(/([A-Za-z_][\w.:-]*)(?:\$\{|["'`]\s*\+)/g))
    if (m[1]!.length > 2) uses.prefixes.add(key(m[1]!));
  for (const m of source.matchAll(/`\$\{[^}`]*\}(\.[\w.-]+)`/g)) uses.suffixes.add(m[1]!);
  for (const m of source.matchAll(/\.raw\(\s*["'`]([\w.:-]+)["'`]/g)) uses.groups.add(key(m[1]!));
  if (COMPUTED.test(source))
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
