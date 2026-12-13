/** Chiffres clés de l'en-tête de la vue. */
export type ScenarioSummary = {
  scenarios: number;
  ok: number;
  failed: number;
  captures: number;
  /** Requêtes d'écriture distinctes bloquées sur toute la série. */
  blocked: number;
};

type SummaryRow = { status: string; shots: unknown[]; blocked: string[] };

export function scenarioSummary(rows: SummaryRow[]): ScenarioSummary {
  const failed = rows.filter((r) => r.status !== "ok").length;
  return {
    scenarios: rows.length,
    ok: rows.length - failed,
    failed,
    captures: rows.reduce((n, r) => n + r.shots.length, 0),
    blocked: new Set(rows.flatMap((r) => r.blocked)).size,
  };
}
