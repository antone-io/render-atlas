"use client";

import type { FC } from "react";
import { Clapperboard, TriangleAlert } from "lucide-react";
import type { ScenariosReport } from "@core/report/scenarios-types";
import { CaptureMenuProvider } from "@/components/capture-menu/capture-menu-provider";
import { PageContainer } from "@/components/layout/page-container";
import { StaleProvider } from "@/components/stale/stale-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { useAtlasJson } from "@/hooks/use-atlas-json";
import { ScenariosContent } from "./components/scenarios-content";

const MISSING = "No scenarios in this report. Run the capture with --scenarios.";

export const Scenarios: FC = () => {
  const state = useAtlasJson<ScenariosReport>("scenarios.json");
  return (
    <PageContainer>
      {state.status === "loading" && (
        <EmptyState icon={<Spinner />} title="Loading scenarios…" size="lg" />
      )}
      {state.status === "missing" && (
        <EmptyState icon={<Clapperboard />} title={MISSING} size="lg" />
      )}
      {state.status === "error" && (
        <EmptyState
          tone="danger"
          icon={<TriangleAlert />}
          title="Could not load the scenarios"
          description={<span className="font-mono text-xs">{state.message}</span>}
          size="lg"
        />
      )}
      {state.status === "ready" &&
        (state.data.scenarios?.length ? (
          <StaleProvider>
            <CaptureMenuProvider>
              <ScenariosContent report={state.data} />
            </CaptureMenuProvider>
          </StaleProvider>
        ) : (
          <EmptyState
            icon={<Clapperboard />}
            title={MISSING}
            description="No route of this run has a scenario in the config."
            size="lg"
          />
        ))}
    </PageContainer>
  );
};
