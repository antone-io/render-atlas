// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { LauncherInfo } from "../../../../../src/server/launcher-types.ts";
import {
  defaultLocales,
  defaultPersonas,
  defaultViewports,
  isWholeApp,
  onlyValue,
  personaIds,
  type LauncherForm,
} from "./form.ts";

/** Argument shell : laissé nu s'il est sûr, sinon entre apostrophes (`/blog/*` → `'/blog/*'`). */
export function shellArg(value: string): string {
  if (/^[\w@%+=:,./-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Valeur de `--locale` / `--viewport` : null si c'est le défaut, `all` si tout est coché. */
function listFlag(selected: string[], known: string[], fallback: string[]): string | null {
  if (sameList(selected, fallback)) return null;
  if (known.length > 1 && sameList(selected, known)) return "all";
  return selected.join(",");
}

/**
 * Commande CLI équivalente au formulaire, à copier. Seuls les flags différents des défauts
 * apparaissent : la commande reste courte et produit la même capture.
 */
export function buildCommand(form: LauncherForm, info: LauncherInfo): string {
  const parts = ["render-atlas", "capture"];
  const name = form.name.trim();
  if (name) parts.push("--name", shellArg(name));
  // `--all` remplace les trois flags qu'il réunit : `--viewport all --states --scenarios`.
  const all = isWholeApp(form, info);
  if (all) parts.push("--all");
  const only = onlyValue(form);
  if (only) parts.push("--only", shellArg(only));
  const locale = listFlag(form.locales, info.locales, defaultLocales(info));
  if (locale) parts.push("--locale", shellArg(locale));
  const viewport = listFlag(form.viewports, info.viewports, defaultViewports(info));
  if (viewport && !all) parts.push("--viewport", shellArg(viewport));
  const workers = form.workers.trim();
  if (workers && workers !== String(info.defaults.workers))
    parts.push("--workers", shellArg(workers));
  if (form.scale !== info.defaults.scale) parts.push("--scale", String(form.scale));
  if (form.states) {
    if (!all) parts.push("--states");
    const max = form.statesMax.trim();
    if (max && max !== String(info.defaults.statesMax)) parts.push("--states-max", shellArg(max));
    const time = form.statesTime.trim();
    if (time && time !== String(info.defaults.statesTime))
      parts.push("--states-time", shellArg(time));
  }
  if (form.scenarios && info.scenarios && !all) parts.push("--scenarios");
  const persona = listFlag(form.personas, personaIds(info), defaultPersonas(info));
  if (persona) parts.push("--persona", shellArg(persona));
  return parts.join(" ");
}
