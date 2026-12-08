"use client";

import type { FC } from "react";
import type { Summary } from "@core/report/types";
import { useAtlasJson } from "@/hooks/use-atlas-json";
import { CanvasContent } from "./components/canvas-content";
import { CanvasMessage } from "./components/canvas-message";
import type { ScenarioSource, StateSource } from "./libs/layout";

type StatesFile = { items?: StateSource[] };
type ScenariosFile = { scenarios?: ScenarioSource[] };

/** Canevas : toutes les captures du rapport dans un monde zoomable. */
export const Canvas: FC = () => {
  const summary = useAtlasJson<Summary>("summary.json");
  // states.json et scenarios.json sont optionnels (--states, --scenarios) : absents, seules les pages.
  const states = useAtlasJson<StatesFile>("states.json");
  const scenarios = useAtlasJson<ScenariosFile>("scenarios.json");
  const waiting = [summary, states, scenarios].some((s) => s.status === "loading");

  return (
    <main className="flex h-[calc(100dvh-2.75rem)] flex-col overflow-hidden">
      {waiting && <CanvasMessage kind="loading" />}
      {!waiting && summary.status === "missing" && (
        <CanvasMessage kind="error" message="summary.json was not found" />
      )}
      {!waiting && summary.status === "error" && (
        <CanvasMessage kind="error" message={summary.message} />
      )}
      {!waiting && summary.status === "ready" && (
        <CanvasContent
          summary={summary.data}
          states={states.status === "ready" ? (states.data.items ?? []) : []}
          scenarios={scenarios.status === "ready" ? (scenarios.data.scenarios ?? []) : []}
        />
      )}
    </main>
  );
};
