// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { ScenarioStepRecord } from "../../../../../src/report/scenarios-types.ts";

/** Valeur du filtre de statut : scénarios avec au moins une erreur d'étape. */
export const ERRORS = "errors";
/** Erreurs montrées sous une étape avant « +N more ». */
export const MAX_SHOWN_ERRORS = 3;

type WithSteps = { steps: ScenarioStepRecord[] };

/** Total des erreurs d'étape ; `errors` absent sur les rapports plus anciens. */
export function stepErrorCount(steps: ScenarioStepRecord[]): number {
  return steps.reduce((sum, step) => sum + (step.errors?.length ?? 0), 0);
}

/** Erreurs à montrer et nombre de cachées. */
export function shownErrors(
  errors: string[] | undefined,
  max = MAX_SHOWN_ERRORS,
): { shown: string[]; more: number } {
  const list = errors ?? [];
  return { shown: list.slice(0, max), more: Math.max(0, list.length - max) };
}

/** Filtre de statut : `ok`, `failed`, ou `errors` (un scénario failed peut aussi y être). */
export function matchesStatus<T extends WithSteps & { status: string }>(
  row: T,
  status: string,
  all: string,
): boolean {
  if (status === all) return true;
  if (status === ERRORS) return stepErrorCount(row.steps) > 0;
  return row.status === status;
}

export function errorsLabel(count: number): string {
  return `${count} ${count === 1 ? "error" : "errors"}`;
}
