"use client";

import { useEffect, useState } from "react";

import {
  displayedReport,
  embeddedData,
  LIVE_EVENT,
  REPORT_EVENT,
  reportUrl,
  setServedLive,
  setServedReport,
  startLiveReload,
} from "@/libs/report-source";

/** Relecture en mode servi pendant une capture (`render-atlas ui`). */
const SERVED_LIVE_MS = 1000;

export type AtlasJsonState<T> =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

/**
 * Lit un JSON du rapport : embarqué (`atlas-data.js`, relu pendant la capture), sinon
 * servi (`reportUrl`), relu chaque seconde tant que le serveur répond `x-atlas-live`.
 * Absent : `missing` (`summary.json` pendant une capture : `loading`, il va arriver).
 */
export function useAtlasJson<T>(file: string): AtlasJsonState<T> {
  const [state, setState] = useState<AtlasJsonState<T>>({ status: "loading" });
  useEffect(() => {
    if (embeddedData()) {
      // Capture en cours : données relues chaque seconde. Contenu identique : pas de nouveau rendu.
      let last: string | null = null;
      const read = () => {
        const data = embeddedData()?.[file];
        const text = JSON.stringify(data) ?? "";
        if (text === last) return;
        last = text;
        setState(data ? { status: "ready", data: data as T } : { status: "missing" });
      };
      read();
      startLiveReload();
      window.addEventListener(LIVE_EVENT, read);
      return () => window.removeEventListener(LIVE_EVENT, read);
    }
    const controller = new AbortController();
    const url = reportUrl(file);
    let timer: number | null = null;
    let last: string | null = null;
    const load = () => {
      fetch(url, { cache: "no-store", signal: controller.signal })
        .then(async (res) => {
          const live = res.headers.get("x-atlas-live") === "1";
          setServedLive(live);
          if (res.ok) setServedReport(res.headers.get("x-atlas-report"));
          if (live) timer = window.setTimeout(load, SERVED_LIVE_MS);
          if (res.status === 404) {
            if (last === "") return;
            last = "";
            // Capture en cours : summary.json arrive avec les premières pages. Les autres JSON
            // (states, scenarios) manquent pour de bon quand leur option n'est pas lancée.
            return setState(
              live && file === "summary.json" ? { status: "loading" } : { status: "missing" },
            );
          }
          if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
          // Contenu identique : pas de nouveau rendu (une relecture par seconde).
          const text = await res.text();
          if (text === last) return;
          last = text;
          setState({ status: "ready", data: JSON.parse(text) as T });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setState({
            status: "error",
            message: error instanceof Error ? error.message : String(error),
          });
        });
    };
    // Rapport réécrit (pages rafraîchies) : la même version est relue, même si une autre capture est
    // devenue le rapport courant. En échec, les données affichées restent.
    const reread = () => {
      const id = displayedReport();
      fetch(id ? `/reports/${encodeURIComponent(id)}/${encodeURIComponent(file)}` : url, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (res) => {
          // Dernière variante retirée, ou ajout annulé : le rapport n'a plus ce fichier.
          if (res.status === 404 && file !== "summary.json") {
            last = "";
            return setState({ status: "missing" });
          }
          const text = res.ok ? await res.text() : last;
          if (!text || text === last) return;
          last = text;
          setState({ status: "ready", data: JSON.parse(text) as T });
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener(REPORT_EVENT, reread);
    return () => {
      window.removeEventListener(REPORT_EVENT, reread);
      controller.abort();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [file]);
  return state;
}
