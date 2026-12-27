// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { Shown } from "../../../src/report/shown.ts";
import type { VariantKey } from "../../../src/report/states-types.ts";

/** Case d'une ligne du menu, et pages qui montrent déjà ces images. */
export type ShownMark = { checked: boolean | "mixed"; on: string[] };

/** Variante, ou scénarios, montrés par ces pages : toutes, quelques-unes (`mixed`) ou aucune. */
export function shownMark(
  shown: Shown | undefined,
  pages: readonly string[],
  what: VariantKey | "scenarios",
): ShownMark {
  const on = pages.filter((id) =>
    what === "scenarios" ? shown?.scenarios.includes(id) : shown?.variants[id]?.includes(what),
  );
  return { on, checked: on.length > 0 && (on.length === pages.length || "mixed") };
}

/**
 * Pages où cette variante a un sens. « Checked » : celles où une case a été vue à la capture, ou qui
 * en montrent déjà une cochée. Les autres variantes : toutes.
 */
export function pagesFor(
  shown: Shown | undefined,
  pages: readonly string[],
  key: VariantKey,
): string[] {
  if (key !== "checked") return [...pages];
  return pages.filter((id) => shown?.toggles?.includes(id) || shown?.variants[id]?.includes(key));
}

/** « Hover (2 of 3 pages) » : une section où seules quelques pages ont ces images. */
export function markLabel(label: string, { checked, on }: ShownMark, total: number): string {
  return checked === "mixed" ? `${label} (${on.length} of ${total} pages)` : label;
}
