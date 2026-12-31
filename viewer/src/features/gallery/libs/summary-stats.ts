import type { Summary } from "../../../../../src/report/types.ts";
import type { StatItem } from "../../../components/ui/types.ts";

/**
 * Chiffres de l'en-tête. « Pages » et non « Captures » : les états et les scénarios n'y sont pas.
 * Un compteur à 0 (échec, chargement) passe en texte faible.
 */
export function summaryStats(summary: Pick<Summary, "counts">, total: number): StatItem[] {
  const { ok, failed, loading, skipped } = summary.counts;
  return [
    { label: "Pages", value: total },
    { label: "OK", value: ok, tone: "success" },
    { label: "Failed", value: failed, tone: "danger", dim: !failed },
    { label: "Loading", value: loading, tone: "warning", dim: !loading },
    { label: "Skipped", value: skipped, tone: "neutral" },
  ];
}
