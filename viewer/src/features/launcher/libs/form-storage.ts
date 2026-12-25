// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { LauncherInfo } from "../../../../../src/server/launcher-types.ts";
import { initialForm, parseScale, personaIds, type LauncherForm } from "./form.ts";

/** Stockage minimal (`localStorage` en vrai, un objet en test). */
export type FormStorage = Pick<Storage, "getItem" | "setItem">;

/** Une clé par fichier de config : deux projets ne partagent pas leurs choix. */
export function formStorageKey(info: LauncherInfo): string {
  return `render-atlas:launcher-form:${info.configFile}`;
}

const asString = (value: unknown, fallback: string) =>
  typeof value === "string" ? value : fallback;

/** Valeurs connues de la config seulement, dans son ordre ; aucune : les défauts. */
function pickKnown(value: unknown, known: string[], fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const kept = known.filter((k) => value.includes(k));
  return kept.length ? kept : fallback;
}

/**
 * Formulaire enregistré → formulaire valide pour cette config. Tout champ absent, d'un mauvais
 * type ou inconnu de la config (langue retirée, scénarios supprimés) reprend sa valeur par défaut.
 */
export function restoreForm(info: LauncherInfo, saved: unknown): LauncherForm {
  const base = initialForm(info);
  if (!saved || typeof saved !== "object") return base;
  const s = saved as Record<string, unknown>;
  return {
    name: asString(s.name, base.name),
    only: asString(s.only, base.only),
    children: typeof s.children === "boolean" ? s.children : base.children,
    locales: pickKnown(s.locales, info.locales, base.locales),
    viewports: pickKnown(s.viewports, info.viewports, base.viewports),
    workers: asString(s.workers, base.workers),
    scale: typeof s.scale === "number" ? parseScale(String(s.scale)) : base.scale,
    states: typeof s.states === "boolean" ? s.states : base.states,
    statesMax: asString(s.statesMax, base.statesMax),
    statesTime: asString(s.statesTime, base.statesTime),
    scenarios: info.scenarios && s.scenarios === true,
    personas: pickKnown(s.personas, personaIds(info), base.personas),
  };
}

/** Formulaire enregistré pour cette config, ou les défauts (rien, JSON cassé, stockage refusé). */
export function loadForm(info: LauncherInfo, storage: FormStorage | null): LauncherForm {
  try {
    const text = storage?.getItem(formStorageKey(info));
    return restoreForm(info, text ? (JSON.parse(text) as unknown) : null);
  } catch {
    return initialForm(info);
  }
}

/** Enregistre le formulaire ; stockage plein ou refusé (navigation privée) : ignoré. */
export function saveForm(
  info: LauncherInfo,
  form: LauncherForm,
  storage: FormStorage | null,
): void {
  try {
    storage?.setItem(formStorageKey(info), JSON.stringify(form));
  } catch {
    // Les choix ne seront pas gardés : sans gravité.
  }
}
