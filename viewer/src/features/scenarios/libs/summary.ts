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
  const ok = rows.filter((r) => r.status === "ok").length;
  const running = rows.filter((r) => r.status === "running").length;
  return {
    scenarios: rows.length,
    ok,
    failed: rows.length - ok - running,
    captures: rows.reduce((n, r) => n + r.shots.length, 0),
    blocked: new Set(rows.flatMap((r) => r.blocked)).size,
  };
}
