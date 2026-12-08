// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { LauncherInfo, RunRequest } from "../../../../../src/server/launcher-types.ts";

export type Scale = 1 | 2 | 3;
export const SCALES: Scale[] = [1, 2, 3];

/** État du formulaire. Les nombres restent des chaînes : un champ vide ou en cours de saisie reste éditable. */
export type LauncherForm = {
  only: string;
  locales: string[];
  viewports: string[];
  workers: string;
  scale: Scale;
  states: boolean;
  statesMax: string;
  statesTime: string;
  scenarios: boolean;
};

/** Mêmes défauts que la CLI : première langue, `desktop` ou le premier écran. */
export function defaultLocales(info: LauncherInfo): string[] {
  return info.locales.slice(0, 1);
}

export function defaultViewports(info: LauncherInfo): string[] {
  if (info.viewports.includes("desktop")) return ["desktop"];
  return info.viewports.slice(0, 1);
}

function toScale(value: number): Scale {
  return value === 1 || value === 3 ? value : 2;
}

export function initialForm(info: LauncherInfo): LauncherForm {
  return {
    only: "",
    locales: defaultLocales(info),
    viewports: defaultViewports(info),
    workers: String(info.defaults.workers),
    scale: toScale(info.defaults.scale),
    states: false,
    statesMax: String(info.defaults.statesMax),
    statesTime: String(info.defaults.statesTime),
    scenarios: false,
  };
}

/** Ajoute ou retire une valeur, en gardant l'ordre de la config (`known`). */
export function toggleValue(list: string[], value: string, known: string[]): string[] {
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  return known.filter((v) => next.includes(v));
}

/** Entier strict : `"3"` oui, `"3.5"`, `""` ou `"3x"` non. */
function toInteger(value: string): number | null {
  return /^\s*\d+\s*$/.test(value) ? Number(value) : null;
}

/** Premier problème du formulaire (texte visible), null si la capture peut partir. Mêmes règles que la CLI. */
export function formError(form: LauncherForm): string | null {
  if (!form.locales.length) return "Pick at least one locale.";
  if (!form.viewports.length) return "Pick at least one viewport.";
  const workers = toInteger(form.workers);
  if (workers === null || workers < 1) return "Workers: integer >= 1.";
  if (form.states) {
    const max = toInteger(form.statesMax);
    if (max === null || max < 1) return "States max: integer >= 1.";
    const time = toInteger(form.statesTime);
    if (time === null || time < 5) return "States time: seconds >= 5.";
  }
  return null;
}

/**
 * Formulaire → corps de `POST /api/run`. Les valeurs sont envoyées telles quelles (le serveur
 * les vérifie) ; les limites de `--states` seulement si la case est cochée.
 */
export function toRunRequest(form: LauncherForm, info: LauncherInfo): RunRequest {
  const request: RunRequest = {
    locales: [...form.locales],
    viewports: [...form.viewports],
    workers: Number(form.workers),
    scale: form.scale,
  };
  const only = form.only.trim();
  if (only) request.only = only;
  if (form.states) {
    request.states = true;
    request.statesMax = Number(form.statesMax);
    request.statesTime = Number(form.statesTime);
  }
  if (form.scenarios && info.scenarios) request.scenarios = true;
  return request;
}
