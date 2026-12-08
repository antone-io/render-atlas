"use client";

import { useEffect, useState } from "react";

import { embeddedData, LIVE_EVENT, startLiveReload } from "@/libs/report-source";

export type AtlasJsonState<T> =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

/**
 * Lit un JSON du rapport : embarqué (`atlas-data.js`, relu pendant la capture), sinon
 * `/atlas/<file>` (dev). Absent : `missing`.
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
    const url = `/atlas/${file}`;
    fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (res.status === 404) return setState({ status: "missing" });
        if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
        setState({ status: "ready", data: (await res.json()) as T });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });
    return () => controller.abort();
  }, [file]);
  return state;
}
