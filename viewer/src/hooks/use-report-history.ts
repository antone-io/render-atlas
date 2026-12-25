"use client";

import { useEffect, useState } from "react";
import type { ReportHistory } from "@core/report/history-types";

import { isReportHistory, mergeHistory } from "@/libs/report-history";
import { embeddedData } from "@/libs/report-source";

/** Relecture pendant une capture : nombre d'images à jour, puis fin de la capture. */
const WATCH_MS = 3000;

async function fetchHistory(): Promise<ReportHistory | null> {
  // file:// ou rapport embarqué : pas de serveur, donc une seule version.
  if (window.location.protocol === "file:" || embeddedData()) return null;
  try {
    const res = await fetch("/api/reports", { cache: "no-store" });
    const data: unknown = res.ok ? await res.json() : null;
    return isReportHistory(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Versions du serveur (`GET /api/reports`), null sans serveur. Relues au retour sur la fenêtre,
 * pendant une capture et une fois à sa fin. `live` : le rapport affiché est en cours.
 */
export function useReportHistory(live: boolean): ReportHistory | null {
  const [history, setHistory] = useState<ReportHistory | null>(null);
  const watching = live || Boolean(history?.reports.some((r) => r.live));
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      void fetchHistory().then((next) => {
        if (!cancelled && next) setHistory((prev) => mergeHistory(prev, next, live));
      });
    load();
    window.addEventListener("focus", load);
    const timer = watching ? window.setInterval(load, WATCH_MS) : null;
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [live, watching]);
  return history;
}
