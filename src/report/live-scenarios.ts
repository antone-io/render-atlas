/**
 * Scénarios d'une capture en cours : chaque étape se voit dès son image, sans attendre la fin du
 * scénario. Tant qu'il joue, ses étapes pas encore refaites gardent leur image d'avant.
 */
import type { ScenarioRecord, ScenarioStepRecord } from "./scenarios-types.js";
import { pageId } from "./sources-types.js";

/** Id d'un scénario dans un rapport : une page (et son compte), un nom. */
export const scenarioId = (s: ScenarioRecord) => `${pageId(s)}|${s.name}`;

/** Images déjà prises du scénario `next`, à la place de celles du même nom dans `before`. */
export function withNewSteps(before: ScenarioRecord, next: ScenarioRecord): ScenarioRecord {
  const steps: ScenarioStepRecord[] = [...before.steps];
  let at = -1;
  for (const step of next.steps) {
    if (!step.file) continue;
    const known = steps.findIndex((s) => s.name !== undefined && s.name === step.name);
    // Étape ajoutée au scénario depuis : à la suite de la précédente.
    if (known < 0) steps.splice(++at, 0, step);
    else steps[(at = known)] = step;
  }
  return { ...before, steps };
}

/**
 * Scénario rejoué → ce que montre le rapport. En cours : les images déjà refaites, puis celles
 * d'avant (`running`) ; null s'il n'y a encore rien à montrer. En échec : toutes les images d'avant
 * si elles étaient complètes, avec la cause, plutôt qu'un mélange de deux versions du site.
 */
export function replaceScenario(
  before: ScenarioRecord | undefined,
  next: ScenarioRecord,
): ScenarioRecord | null {
  if (next.running) {
    if (!next.steps.some((step) => step.file)) return before ?? null;
    return before ? { ...withNewSteps(before, next), running: true } : next;
  }
  const complete =
    before?.steps.some((step) => step.file) && before.steps.every((step) => step.status === "ok");
  if (next.status !== "failed" || !before || !complete) return next;
  const i = next.steps.findIndex((step) => step.status === "failed");
  const step = next.steps[i];
  const cause =
    next.error ??
    (step && `step ${i + 1}/${next.steps.length}, ${step.label}: ${step.reason ?? "failed"}`);
  return { ...next, steps: before.steps, error: `Previous images kept: ${cause ?? "failed"}` };
}

/** Capture finie ou arrêtée : un scénario coupé en plein milieu n'est plus en cours. */
export function endScenario(s: ScenarioRecord): ScenarioRecord {
  if (!s.running) return s;
  const { running: _running, ...rest } = s;
  // `ok` : images d'un essai complet, en partie reprises.
  return rest.status === "ok" ? rest : { ...rest, error: rest.error ?? "stopped before its end" };
}
