"use client";

import type { Summary } from "@core/report/types";

import { useAtlasJson } from "@/hooks/use-atlas-json";

export type SummaryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; summary: Summary };

/** Le rapport est lu au runtime : l'export statique ne connaît pas les captures au build. */
export function useSummary(): SummaryState {
  const state = useAtlasJson<Summary>("summary.json");
  if (state.status === "loading") return state;
  if (state.status === "missing") return { status: "error", message: "summary.json not found" };
  if (state.status === "error") return state;
  if (state.data.version !== 1)
    return {
      status: "error",
      message: `Unsupported summary version: ${String(state.data.version)}`,
    };
  return { status: "ready", summary: state.data };
}
