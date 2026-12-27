"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from "react";
import type { Removal } from "@core/report/shown";
import type { VariantKey } from "@core/report/states-types";
import type { StaleReport } from "@core/report/stale-types";
import type { UndoAction } from "@core/report/undo";
import {
  moveHistory as postHistory,
  removeShown,
  startRefresh,
  stopRun,
} from "@/features/launcher/libs/api";
import { displayedReport, embeddedData, notifyReportChange } from "@/libs/report-source";
import { isStaleReport, waitingPages } from "@/libs/stale";
import { NO_STALE, StaleContext, type Stale } from "./stale-context";

/** Le code peut changer à tout moment dans l'éditeur : relu souvent, la réponse est rapide. */
const POLL_MS = 5000;
const REFRESH_POLL_MS = 1000;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Suit les images obsolètes du rapport affiché (`GET /api/stale`), et en refait les pages. À poser
 * quand le rapport est chargé : sa version est alors connue. Quand le serveur a réécrit le rapport,
 * les vues relisent leurs données.
 */
export const StaleProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [report, setReport] = useState<StaleReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef({ text: "", report: "", revision: null as number | null, running: false });
  const pollRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (window.location.protocol === "file:" || embeddedData()) return;
    let timer = 0;
    let cancelled = false;
    let turn = 0;
    const poll = async () => {
      window.clearTimeout(timer);
      const mine = ++turn;
      let next: StaleReport | null = null;
      let wait = POLL_MS;
      try {
        const id = displayedReport();
        const query = id ? `?report=${encodeURIComponent(id)}` : "";
        const res = await fetch(`/api/stale${query}`, { cache: "no-store" });
        // Serveur d'avant cette fonction, ou rapport supprimé : relu au retour sur la fenêtre.
        if (res.status === 404) wait = 0;
        const data: unknown = res.ok ? await res.json() : null;
        if (isStaleReport(data)) next = data;
      } catch {
        // Serveur arrêté : les badges affichés restent, on réessaie.
        if (!cancelled && mine === turn) timer = window.setTimeout(poll, POLL_MS);
        return;
      }
      if (cancelled || mine !== turn) return;
      const before = last.current;
      const text = JSON.stringify(next);
      const refresh = next?.launcher?.refresh;
      const running = refresh?.state === "running";
      last.current = {
        text,
        report: next?.report ?? "",
        revision: next?.revision ?? null,
        running,
      };
      if (text !== before.text) setReport(next);
      // Seulement un rafraîchissement suivi d'ici : pas l'erreur d'hier à l'ouverture de la page.
      if (before.running && !running && refresh?.state === "failed")
        setError(refresh.error ?? "Refresh failed: see the log on the Run page");
      const same = before.text !== "" && before.report === last.current.report;
      if (same && before.revision !== last.current.revision) notifyReportChange();
      if (running) wait = REFRESH_POLL_MS;
      // Onglet caché : rien à montrer, relu à son retour.
      if (wait && !document.hidden) timer = window.setTimeout(poll, wait);
    };
    const wake = () => {
      if (!document.hidden) void poll();
    };
    pollRef.current = () => void poll();
    void poll();
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  const shown = report?.report ?? null;
  const refresh = useCallback(
    (pages?: string[], variants?: VariantKey[]) => {
      if (!shown) return;
      setError(null);
      startRefresh({
        report: shown,
        ...(pages ? { pages } : {}),
        ...(variants ? { variants } : {}),
      })
        .then(({ refresh: started }) => {
          // Montré tout de suite : le bouton ne reste pas une seconde sans réponse.
          last.current.running = true;
          setReport((r) => r && { ...r, launcher: { running: true, refresh: started ?? null } });
        })
        .catch((e: unknown) => setError(messageOf(e)))
        .finally(() => pollRef.current());
    },
    [shown],
  );
  const stop = useCallback(() => {
    stopRun().catch((e: unknown) => setError(messageOf(e)));
  }, []);
  const remove = useCallback(
    (removal: Removal) => {
      if (!shown) return;
      setError(null);
      removeShown({ report: shown, ...removal })
        .catch((e: unknown) => setError(messageOf(e)))
        .finally(() => pollRef.current());
    },
    [shown],
  );
  const moveHistory = useCallback(
    async (action: UndoAction) => {
      if (!shown) return null;
      setError(null);
      try {
        return (await postHistory({ report: shown, action })).label;
      } catch (e: unknown) {
        setError(messageOf(e));
        return null;
      } finally {
        pollRef.current();
      }
    },
    [shown],
  );
  const clearError = useCallback(() => setError(null), []);

  // Même ensemble tant que la liste ne change pas : pendant un rafraîchissement, l'avancée arrive
  // chaque seconde et le canevas ne doit pas refaire sa disposition.
  const staleKey = Object.entries(report?.pages ?? {})
    .flatMap(([id, page]) => (page.total > 0 ? [id] : []))
    .join("\n");
  const ids = useMemo(() => new Set(staleKey ? staleKey.split("\n") : []), [staleKey]);

  const value = useMemo<Stale>(() => {
    if (!report) return { ...NO_STALE, error, clearError };
    const { launcher } = report;
    const current =
      launcher?.refresh?.state === "running" && launcher.refresh.report === report.report
        ? launcher.refresh
        : null;
    return {
      report,
      ids,
      refreshing: waitingPages(current),
      canRefresh: Boolean(launcher),
      busy: Boolean(launcher?.running),
      progress: current && { done: current.done, total: current.pages.length },
      error,
      refresh,
      stop,
      remove,
      moveHistory,
      clearError,
    };
  }, [report, ids, error, refresh, stop, remove, moveHistory, clearError]);

  return <StaleContext.Provider value={value}>{children}</StaleContext.Provider>;
};
