/** Titre d'un élément capturé : son nom d'abord, ce qui aide à le reconnaître ensuite. */
export type ElementTitle = { name: string; detail: string };

/**
 * « Checkbox [checkbox] » + « Terms » → « Checkbox », « “Terms” ». Le libellé du rapport sert de clé
 * de recherche : ses crochets et parenthèses n'ont pas à être lus. Un rôle qui répète le nom part.
 */
export function elementTitle(item: {
  label: string;
  component: string;
  text?: string;
  shownBy?: { text: string };
  states?: { popup?: unknown };
}): ElementTitle {
  const { label, component: name, text } = item;
  // Fenêtre : son titre et le bouton qui l'ouvre la nomment mieux que son composant.
  if (item.states?.popup)
    return {
      name: text || name,
      detail: item.shownBy?.text ? `opened by “${item.shownBy.text}”` : "",
    };
  if (!label.startsWith(name)) return { name: label, detail: text ? `“${text}”` : "" };
  const rest = label.slice(name.length);
  const marks = [...rest.matchAll(/\[([^\]]+)\]|\(([^)]+)\)/g)].map((m) => (m[1] ?? m[2])!);
  const flags = rest.replace(/\[[^\]]+\]|\([^)]+\)/g, " ").trim();
  const known = name.toLowerCase();
  const kinds = [...new Set(marks)].filter((mark) => mark.toLowerCase() !== known);
  const detail = [text && `“${text}”`, ...kinds, flags].filter(Boolean).join(" · ");
  return { name, detail };
}
