"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RunRequest, RunStatus } from "@core/server/launcher-types";

import { pollRun, startRun, stopRun } from "../libs/api";
import { EMPTY_LOG, mergeLog, type RunLog } from "../libs/run";

const POLL_MS = 1000;

/**
 * Run suivi par la page : lancement, arrêt, et log relu chaque seconde tant qu'il tourne
 * (`GET /api/run?since=N` : seules les nouvelles lignes reviennent).
 */
export function useRun(initial: RunStatus | null) {
  const [status, setStatus] = useState<RunStatus | null>(initial);
  const [log, setLog] = useState<RunLog>(() =>
    initial ? mergeLog(EMPTY_LOG, initial) : EMPTY_LOG,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  // Ref : la boucle de polling lit le dernier `since` sans se relancer à chaque ligne.
  const logRef = useRef(log);
  useEffect(() => {
    logRef.current = log;
  }, [log]);

  const apply = useCallback((next: RunStatus) => {
    setStatus(next);
    setLog((prev) => mergeLog(prev, next));
  }, []);

  const running = status?.state === "running";
  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      pollRun(logRef.current.next)
        .then((next) => {
          if (cancelled) return;
          setError(null);
          apply(next);
          // Relance la boucle même si rien n'a changé (aucune ligne, même état).
          setRetry((n) => n + 1);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setError(
            `Lost contact with the server: ${err instanceof Error ? err.message : String(err)}`,
          );
          setRetry((n) => n + 1);
        });
    }, POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [running, retry, apply]);

  /** Lance une capture ; faux si le serveur l'a refusée. */
  const start = useCallback(async (request: RunRequest): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const next = await startRun(request);
      setLog(mergeLog(EMPTY_LOG, next));
      setStatus(next);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const stop = useCallback(async () => {
    setBusy(true);
    try {
      apply(await stopRun());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [apply]);

  return { status, log: log.lines, error, busy, start, stop };
}
