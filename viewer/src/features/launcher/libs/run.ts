// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import type { RunState, RunStatus } from "../../../../../src/server/launcher-types.ts";

export type Tone = "success" | "info" | "warning" | "neutral" | "danger";

/** Log suivi par la page : lignes reçues et numéro de la prochaine ligne à demander (`since`). */
export type RunLog = { runId: number; lines: string[]; next: number };

export const EMPTY_LOG: RunLog = { runId: -1, lines: [], next: 0 };

/**
 * Ajoute les lignes d'une réponse `GET /api/run?since=N`. Un autre run repart de zéro.
 * Recouvrement (réponse en retard) : les lignes déjà reçues sont remplacées, pas doublées.
 */
export function mergeLog(prev: RunLog, status: RunStatus): RunLog {
  const base = prev.runId === status.id ? prev.lines : [];
  const start = Math.min(status.logStart, base.length);
  const lines = [...base.slice(0, start), ...status.log];
  return {
    runId: status.id,
    lines,
    next: Math.max(status.logStart + status.log.length, lines.length),
  };
}

export const STATE_LABEL: Record<RunState, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
};

export const STATE_TONE: Record<RunState, Tone> = {
  running: "info",
  done: "success",
  failed: "danger",
  stopped: "warning",
};

/** Durée lisible : `8 s`, `2 min 05 s`, `1 h 02 min`. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return `${hours} h ${String(minutes).padStart(2, "0")} min`;
  if (minutes) return `${minutes} min ${String(seconds).padStart(2, "0")} s`;
  return `${seconds} s`;
}

/** Durée d'un run : jusqu'à `endedAt`, ou jusqu'à `now` s'il tourne encore. */
export function runDuration(status: Pick<RunStatus, "startedAt" | "endedAt">, now: number): number {
  const start = Date.parse(status.startedAt);
  const end = status.endedAt ? Date.parse(status.endedAt) : now;
  return Number.isNaN(start) || Number.isNaN(end) ? 0 : end - start;
}

/** Message lisible d'une réponse en erreur de l'API (corps JSON `{ error }` / `{ message }` ou texte). */
export function errorMessage(status: number, body: string): string {
  let detail = body.trim();
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object") {
      const record = parsed as Record<string, unknown>;
      const text = record.error ?? record.message;
      if (typeof text === "string") detail = text;
    }
  } catch {
    // Corps en texte brut : gardé tel quel.
  }
  if (status === 409)
    return detail ? `A capture is already running: ${detail}` : "A capture is already running.";
  if (status === 400) return detail ? `Invalid options: ${detail}` : "Invalid options.";
  return detail ? `Server error (${status}): ${detail}` : `Server error (${status}).`;
}
