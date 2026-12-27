import { mocksProblems } from "../mocks/registry.js";
import type { Scenario, ScenarioAction, ScenarioTarget, ScenarioText } from "./types.js";

export type Messages = Record<string, unknown>;

export const ACTIONS: ScenarioAction[] = [
  "click",
  "rightclick",
  "hover",
  "fill",
  "press",
  "expect",
  "expectText",
  "expectUrl",
  "goto",
  "wait",
  "capture",
];
const NEEDS_TARGET = new Set<string>(["click", "rightclick", "hover", "fill", "expect"]);
const LOCATORS = ["role", "testId", "label", "text", "css"] as const;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Chemin local : commence par "/", sans "//" (hôte ou schéma) ni "\\" (lu comme "/" par le navigateur).
const isLocalPath = (path: string) => path.startsWith("/") && !/\/\/|\\/.test(path);

/**
 * Libellés d'actions qui écrivent ou détruisent (anglais et français) : refusés à la validation
 * et au moment du clic. Mieux vaut refuser un libellé sûr que cliquer sur « Supprimer ».
 */
export const DANGER_RE =
  /supprim|delete|retir|remove|d[ée]connect|logout|log out|sign out|archiv|bann|r[ée]voq|revoke|vider|empty trash|cr[ée]er|create|envoy|send|enregistr|save|valider|confirm/i;

/** Aide de typage pour un fichier `.mjs` : rend la liste telle quelle. */
export function defineScenarios(scenarios: Scenario[]): Scenario[] {
  return scenarios;
}

/** Texte d'une cible : chaîne, RegExp, ou clé de traduction lue dans `messages`. */
export function resolveText(value: ScenarioText, messages: Messages): string | RegExp {
  if (value instanceof RegExp || typeof value === "string") return value;
  if (value && typeof value.t === "string") {
    const found = value.t
      .split(".")
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        messages,
      );
    if (typeof found !== "string") throw new Error(`missing translation key: ${value.t}`);
    return found;
  }
  throw new Error("invalid target text");
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function targetProblems(target: unknown, messagesList: Messages[], where: string): string[] {
  const problems: string[] = [];
  for (const one of [target].flat() as Array<ScenarioTarget | undefined>) {
    const ways = LOCATORS.filter((k) => one?.[k] !== undefined);
    if (!one || ways.length !== 1) {
      problems.push(`${where}: target needs exactly one of ${LOCATORS.join(", ")}`);
      continue;
    }
    for (const key of ["name", "label", "text"] as const) {
      const value = one[key];
      if (value === undefined) continue;
      for (const messages of messagesList) {
        try {
          const text = resolveText(value, messages);
          if (DANGER_RE.test(String(text)))
            problems.push(`${where}: destructive label "${String(text)}"`);
        } catch (error) {
          problems.push(`${where}: ${errorText(error)}`);
        }
      }
    }
    if (one.within) problems.push(...targetProblems(one.within, messagesList, `${where} (within)`));
  }
  return problems;
}

const isPath = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("/");

/** Texte attendu par `expectText` : seulement lu, donc pas de contrôle de libellé destructif. */
function textProblems(text: unknown, messagesList: Messages[], where: string): string[] {
  const shaped =
    (typeof text === "string" && text !== "") ||
    text instanceof RegExp ||
    (typeof text === "object" && text !== null && typeof (text as { t?: unknown }).t === "string");
  if (!shaped) return [`${where}: text is required`];
  const problems: string[] = [];
  for (const messages of messagesList) {
    try {
      resolveText(text as ScenarioText, messages);
    } catch (error) {
      problems.push(`${where}: ${errorText(error)}`);
    }
  }
  return problems;
}

/**
 * Problèmes d'un scénario (liste vide : valide). `messagesList` : messages de chaque langue
 * vérifiée. Tourne avant de jouer : un scénario invalide n'ouvre rien.
 */
export function validateScenario(scenario: Scenario, messagesList: Messages[] = [{}]): string[] {
  // La config vient d'un fichier JS : rien ne garantit la forme.
  const loose = scenario as Partial<Scenario> | undefined;
  const problems: string[] = [];
  if (!KEBAB.test(loose?.name ?? "")) problems.push("name must be kebab-case");
  if (!loose?.title) problems.push("title is required");
  problems.push(...mocksProblems(loose?.mocks));
  if (!Array.isArray(loose?.steps) || !loose.steps.length) {
    problems.push("at least one step");
    return problems;
  }
  const captures = new Set<string>();
  loose.steps.forEach((step, i) => {
    const s = step as Record<string, unknown> & { action: string };
    const where = `step ${i + 1} (${String(s?.action)})`;
    if (!ACTIONS.includes(s?.action as ScenarioAction)) {
      problems.push(`${where}: unknown action`);
      return;
    }
    if (NEEDS_TARGET.has(s.action) && !s.target) problems.push(`${where}: target is required`);
    if (s.target) problems.push(...targetProblems(s.target, messagesList, where));
    if (s.action === "fill" && typeof s.value !== "string")
      problems.push(`${where}: value is required`);
    if (s.action === "press" && !s.key) problems.push(`${where}: key is required`);
    if (s.action === "press" && s.key === "Enter" && s.submit !== "validation")
      problems.push(`${where}: Enter submits the form, submit: "validation" is required`);
    if (s.action === "wait" && !(Number(s.ms) > 0)) problems.push(`${where}: ms is required`);
    if (s.action === "expectText") problems.push(...textProblems(s.text, messagesList, where));
    if (s.action === "expectUrl" && !(s.path instanceof RegExp) && !isPath(s.path))
      problems.push(`${where}: path must start with "/" or be a RegExp`);
    if (s.action === "goto") {
      if (!isPath(s.path) || !isLocalPath(s.path))
        problems.push(`${where}: path must be a local path starting with "/"`);
      if (loose.navigate !== true) problems.push(`${where}: goto needs navigate: true`);
    }
    if (s.action === "capture") {
      const name = typeof s.name === "string" ? s.name : "";
      if (!KEBAB.test(name)) problems.push(`${where}: capture name must be kebab-case`);
      else if (captures.has(name)) problems.push(`${where}: capture "${name}" appears twice`);
      captures.add(name);
      if (s.height !== undefined && !(Number(s.height) > 0 && s.target))
        problems.push(`${where}: height must be a number > 0, with a target`);
    }
  });
  if (!captures.size) problems.push("at least one capture");
  return problems;
}
