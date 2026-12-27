/**
 * Ce que le rapport montre pour chaque page (variantes, scénarios), et son retrait.
 *
 * Le menu de la galerie coche ce qui est là. Décocher retire du rapport, pas du disque : l'action
 * s'annule (`undo.ts`), donc les images doivent rester.
 */
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { writeJson } from "./read-report.js";
import type { ScenariosReport } from "./scenarios-types.js";
import { pageId } from "./sources-types.js";
import {
  VARIANT_KEYS,
  type StateKey,
  type StatesItem,
  type StatesJson,
  type StateShot,
  type VariantKey,
} from "./states-types.js";
import type { Summary } from "./types.js";
import { beginStep } from "./undo.js";

/** Montré dans le rapport, par page (`pageId`). Absente d'ici : rien. */
export type Shown = {
  variants: Record<string, VariantKey[]>;
  scenarios: string[];
  /** Pages avec une case, une radio ou un interrupteur à cocher (`PageResult.toggles`). */
  toggles: string[];
  /** Pages sans rien à cocher (`toggles: false`). Dans aucune des deux listes : pas su. */
  noToggles: string[];
};

/** À retirer de ces pages. */
export type Removal = { pages: string[]; variants?: VariantKey[]; scenarios?: boolean };

const readJson = <T>(file: string): T | null =>
  existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;

const pageOf = (item: StatesItem) => pageId({ ...item, routeKey: item.page.routeKey });
const isShown = (shot: StateShot | undefined) => Boolean(shot?.file || shot?.same);

/** `open-hover`… vont avec `open`. Le repos n'est pas une variante. */
const variantOf = (key: string): VariantKey | undefined =>
  key.startsWith("open") ? "open" : VARIANT_KEYS.find((variant) => variant === key);

/** Contenu apparu (menu, bulle) : il vient de la variante qui l'a montré. Une fenêtre a la sienne. */
const sourceOf = ({ shownBy, states }: StatesItem): VariantKey | undefined =>
  shownBy && !states.popup ? (shownBy.action === "click" ? "open" : "tooltip") : undefined;

function variantsOf(item: StatesItem): VariantKey[] {
  const shown = Object.entries(item.states).filter(([, shot]) => isShown(shot));
  if (!shown.length) return [];
  return [...shown.map(([key]) => variantOf(key)), sourceOf(item)].filter(
    (key) => key !== undefined,
  );
}

export function shownIn(
  states: StatesJson | null,
  scenarios: ScenariosReport | null,
  summary: Pick<Summary, "results"> | null,
): Shown {
  const byPage = new Map<string, Set<VariantKey>>();
  for (const item of states?.items ?? []) {
    const id = pageOf(item);
    const known = byPage.get(id) ?? new Set();
    for (const key of variantsOf(item)) known.add(key);
    if (known.size) byPage.set(id, known);
  }
  const pagesWith = (toggles: boolean) =>
    (summary?.results ?? []).filter((r) => r.toggles === toggles).map((r) => pageId(r));
  return {
    variants: Object.fromEntries(
      [...byPage].map(([id, keys]) => [id, VARIANT_KEYS.filter((key) => keys.has(key))]),
    ),
    scenarios: [...new Set((scenarios?.scenarios ?? []).map((s) => pageId(s)))],
    toggles: pagesWith(true),
    noToggles: pagesWith(false),
  };
}

/** Élément sans ces variantes ; null : il ne montre plus rien d'autre que son repos. */
function without(item: StatesItem, removed: ReadonlySet<VariantKey>): StatesItem | null {
  const source = sourceOf(item);
  if (removed.size === VARIANT_KEYS.length || (source && removed.has(source))) return null;
  const all = Object.entries(item.states) as Array<[StateKey, StateShot]>;
  const kept = all.filter(([key]) => {
    const variant = variantOf(key);
    return !variant || !removed.has(variant);
  });
  if (kept.length === all.length) return item;
  const next = { ...item, states: Object.fromEntries(kept) };
  return variantsOf(next).length ? next : null;
}

export function removeVariants(
  states: StatesJson,
  pages: ReadonlySet<string>,
  variants: readonly VariantKey[],
): StatesJson {
  const removed = new Set(variants);
  const items = states.items.flatMap((item) =>
    pages.has(pageOf(item)) ? (without(item, removed) ?? []) : item,
  );
  return {
    items,
    pages: states.pages.map((page) => {
      const id = pageId(page);
      return pages.has(id)
        ? { ...page, captured: items.filter((item) => pageOf(item) === id).length }
        : page;
    }),
  };
}

/** Retire du rapport, en une action annulable. Rend son nom ; null : il n'y avait rien à retirer. */
export function removeShown(reportDir: string, removal: Removal): string | null {
  const file = (name: string) => path.join(reportDir, name);
  const states = readJson<StatesJson>(file("states.json"));
  const scenarios = readJson<ScenariosReport>(file("scenarios.json"));
  const shown = shownIn(states, scenarios, null);
  const variants = VARIANT_KEYS.filter((key) => removal.variants?.includes(key));
  const touched = [...new Set(removal.pages)].filter(
    (id) =>
      shown.variants[id]?.some((key) => variants.includes(key)) ||
      (removal.scenarios && shown.scenarios.includes(id)),
  );
  const summary = readJson<Summary>(file("summary.json"));
  if (!touched.length || !summary) return null;
  const pages = new Set(touched);
  const what = [
    ...(variants.length === VARIANT_KEYS.length ? ["all variants"] : variants),
    ...(removal.scenarios ? ["scenarios"] : []),
  ].join(", ");
  const label = `Remove ${what} · ${touched.length} ${touched.length === 1 ? "page" : "pages"}`;
  beginStep(reportDir, label);
  // Fichier vide retiré : la galerie n'ouvre pas une vue sans rien dedans.
  const write = (name: string, data: unknown, empty: boolean) =>
    empty ? rmSync(file(name), { force: true }) : writeJson(file(name), data);
  if (states && variants.length) {
    const next = removeVariants(states, pages, variants);
    write("states.json", next, !next.items.length);
  }
  if (scenarios && removal.scenarios) {
    const kept = scenarios.scenarios.filter((s) => !pages.has(pageId(s)));
    write("scenarios.json", { ...scenarios, scenarios: kept }, !kept.length);
    summary.results = summary.results.map((result) => {
      if (!pages.has(pageId(result))) return result;
      const { scenarios: _scenarios, ...rest } = result;
      return rest;
    });
  }
  // En dernier : la galerie relit le rapport quand ce fichier change.
  writeJson(file("summary.json"), summary);
  return label;
}
