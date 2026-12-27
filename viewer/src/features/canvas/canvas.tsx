"use client";

import type { FC } from "react";
import { TriangleAlert } from "lucide-react";
import type { Summary } from "@core/report/types";
import { StaleProvider } from "@/components/stale/stale-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { useAtlasJson } from "@/hooks/use-atlas-json";
import { CanvasContent } from "./components/canvas-content";
import type { ScenarioSource, StateSource } from "./libs/layout";

type StatesFile = { items?: StateSource[] };
type ScenariosFile = { scenarios?: ScenarioSource[] };

/** Une seule liste vide : une nouvelle à chaque rendu referait la disposition. */
const NONE: never[] = [];

/** Canevas : toutes les captures du rapport dans un monde zoomable. */
export const Canvas: FC = () => {
  const summary = useAtlasJson<Summary>("summary.json");
  // states.json et scenarios.json sont optionnels (--states, --scenarios) : absents, seules les pages.
  const states = useAtlasJson<StatesFile>("states.json");
  const scenarios = useAtlasJson<ScenariosFile>("scenarios.json");
  const waiting = [summary, states, scenarios].some((s) => s.status === "loading");
  const error = waiting
    ? null
    : summary.status === "missing"
      ? "summary.json was not found"
      : summary.status === "error"
        ? summary.message
        : null;

  return (
    <main className="flex h-[calc(100dvh-var(--header-height))] flex-col overflow-hidden">
      {waiting && (
        <div className="flex flex-1 items-center justify-center p-6">
          <EmptyState icon={<Spinner />} title="Loading report…" className="max-w-md" />
        </div>
      )}
      {error !== null && (
        <div className="flex flex-1 items-center justify-center p-6">
          <EmptyState
            tone="danger"
            icon={<TriangleAlert />}
            title="Could not load the report"
            description={<span className="font-mono text-xs">{error}</span>}
            className="max-w-md"
          />
        </div>
      )}
      {!waiting && summary.status === "ready" && (
        <StaleProvider>
          <CanvasContent
            summary={summary.data}
            states={states.status === "ready" ? (states.data.items ?? NONE) : NONE}
            scenarios={scenarios.status === "ready" ? (scenarios.data.scenarios ?? NONE) : NONE}
          />
        </StaleProvider>
      )}
    </main>
  );
};
