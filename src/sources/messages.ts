import path from "node:path";

import type { Uses } from "./uses.js";

/** Un texte traduit : `comments.sidebar.title`, et sa valeur. */
export type Message = { key: string; value: string };

/** Fichier de textes d'une langue : `messages/fr.json`, ou `messages/fr/comments.json`. */
export function isMessages(file: string, locale: string): boolean {
  if (path.extname(file) !== ".json" || file.includes("node_modules")) return false;
  return path.basename(file, ".json") === locale || path.basename(path.dirname(file)) === locale;
}

/** Textes d'un fichier. Null si ce n'est pas un objet JSON. */
export function parseMessages(source: string): Message[] | null {
  const out: Message[] = [];
  const read = (value: unknown, key: string) => {
    if (value && typeof value === "object" && !Array.isArray(value))
      for (const [name, child] of Object.entries(value)) read(child, key ? `${key}.${name}` : name);
    else out.push({ key, value: JSON.stringify(value) });
  };
  try {
    const json: unknown = JSON.parse(source);
    if (!json || typeof json !== "object" || Array.isArray(json)) return null;
    read(json, "");
    return out;
  } catch {
    return null;
  }
}

/**
 * Textes qu'une page peut montrer. Une clé est citée en entier, ou en deux morceaux
 * (`useTranslations("comments")` puis `t("title")`), dans n'importe lequel de ses fichiers : la clé
 * vient parfois d'une liste écrite ailleurs. `file` : `messages/fr/comments.json` donne son nom au groupe.
 */
export function usedMessages(
  messages: Message[],
  uses: Uses,
  file: string,
  locale: string,
): Message[] {
  const { strings } = uses;
  const prefixes = [...uses.prefixes];
  const suffixes = [...uses.suffixes];
  const groups = [...uses.groups];
  const isRest = (rest: string) =>
    strings.has(rest) ||
    groups.some((group) => rest.startsWith(`${group}.`)) ||
    prefixes.some((prefix) => rest.startsWith(prefix)) ||
    suffixes.some((suffix) => rest.endsWith(suffix));
  const name = path.basename(file, ".json");
  const own = name === locale ? "" : `${name}.`;
  const isUsed = (key: string) => {
    if (strings.has(key) || prefixes.some((p) => p.includes(".") && key.startsWith(p))) return true;
    if (groups.some((group) => key.startsWith(`${group}.`))) return true;
    for (let at = key.indexOf("."); at > 0; at = key.indexOf(".", at + 1))
      if (strings.has(key.slice(0, at)) && isRest(key.slice(at + 1))) return true;
    return false;
  };
  return messages.filter(({ key }) => isUsed(own + key) || (own !== "" && isUsed(key)));
}
