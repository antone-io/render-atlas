// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { LauncherInfo, RunRequest } from "../../../../../src/server/launcher-types.ts";

export type Scale = 1 | 2 | 3;
export const SCALES: Scale[] = [1, 2, 3];

/** État du formulaire. Les nombres restent des chaînes : un champ vide ou en cours de saisie reste éditable. */
export type LauncherForm = {
  /** Nom de la version (`--name`), vide : la date seule. */
  name: string;
  only: string;
  /** Pages enfants des chemins de `only` comprises (défaut). Décoché : la page seule (`$` final). */
  children: boolean;
  locales: string[];
  viewports: string[];
  workers: string;
  scale: Scale;
  states: boolean;
  statesMax: string;
  statesTime: string;
  scenarios: boolean;
  /** Ids des personas (`--persona`), vide si la config n'en a pas. */
  personas: string[];
};

/** Défauts du serveur (`defaults` de la config), dans l'ordre de la config comme les cases. */
function configured(list: string[] | undefined, known: string[]): string[] | null {
  const kept = known.filter((v) => list?.includes(v));
  return kept.length ? kept : null;
}

/** Mêmes défauts que la CLI : config, sinon première langue, `desktop` ou le premier écran. */
export function defaultLocales(info: LauncherInfo): string[] {
  const fromConfig = configured(info.defaults.locales, info.locales);
  if (fromConfig) return fromConfig;
  return info.locales.slice(0, 1);
}

export function defaultViewports(info: LauncherInfo): string[] {
  const fromConfig = configured(info.defaults.viewports, info.viewports);
  if (fromConfig) return fromConfig;
  if (info.viewports.includes("desktop")) return ["desktop"];
  return info.viewports.slice(0, 1);
}

/** Ids des personas de la config, dans son ordre. */
export function personaIds(info: LauncherInfo): string[] {
  return (info.personas ?? []).map((p) => p.id);
}

/** Même défaut que la CLI : config, sinon la première persona, ou aucune. */
export function defaultPersonas(info: LauncherInfo): string[] {
  const ids = personaIds(info);
  return configured(info.defaults.personas, ids) ?? ids.slice(0, 1);
}

function toScale(value: number): Scale {
  return value === 1 || value === 3 ? value : 2;
}

/** Options du choix d'échelle : SegmentedFilter ne manie que des chaînes. */
export const SCALE_OPTIONS = SCALES.map((scale) => ({ value: String(scale), label: `${scale}x` }));

/** Valeur d'un segment (`"1"`, `"2"`, `"3"`) → échelle ; inconnue : 2, comme la CLI. */
export function parseScale(value: string): Scale {
  return toScale(Number(value));
}

export function initialForm(info: LauncherInfo): LauncherForm {
  return {
    name: "",
    only: "",
    children: true,
    locales: defaultLocales(info),
    viewports: defaultViewports(info),
    workers: String(info.defaults.workers),
    scale: toScale(info.defaults.scale),
    states: false,
    statesMax: String(info.defaults.statesMax),
    statesTime: String(info.defaults.statesTime),
    scenarios: false,
    personas: defaultPersonas(info),
  };
}

/**
 * Toute l'application, comme `--all` : toutes les pages, tous les écrans, états et scénarios.
 * Langues et comptes restent ceux du formulaire : chacun multiplie la durée de la capture.
 */
export function wholeAppForm(form: LauncherForm, info: LauncherInfo): LauncherForm {
  return {
    ...form,
    only: "",
    viewports: [...info.viewports],
    states: true,
    scenarios: info.scenarios,
  };
}

/** Le formulaire couvre déjà toute l'application (`--all`). */
export function isWholeApp(form: LauncherForm, info: LauncherInfo): boolean {
  return (
    !form.only.trim() &&
    form.viewports.length === info.viewports.length &&
    form.states &&
    form.scenarios === info.scenarios
  );
}

/**
 * Valeur de `--only` envoyée. Case « pages enfants » décochée : un `$` final sur chaque chemin
 * ou URL (la page seule) ; un filtre texte (`projects`) reste tel quel.
 */
export function onlyValue(form: Pick<LauncherForm, "only" | "children">): string {
  const only = form.only.trim();
  if (!only || form.children) return only;
  return only
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => (/^(\/|https?:\/\/)/.test(f) && !f.endsWith("$") ? `${f}$` : f))
    .join(",");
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
export function formError(form: LauncherForm, info?: LauncherInfo): string | null {
  if (!form.locales.length) return "Pick at least one locale.";
  if (info && personaIds(info).length && !form.personas.length) return "Pick at least one account.";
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
  const name = form.name.trim();
  if (name) request.name = name;
  const only = onlyValue(form);
  if (only) request.only = only;
  if (form.states) {
    request.states = true;
    request.statesMax = Number(form.statesMax);
    request.statesTime = Number(form.statesTime);
  }
  if (form.scenarios && info.scenarios) request.scenarios = true;
  if (form.personas.length) request.personas = [...form.personas];
  return request;
}
