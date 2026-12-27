"use client";

import { useCallback, useMemo, useState, type FC } from "react";
import type { StatesJson } from "@core/report/states-types";
import type { Summary } from "@core/report/types";
import { MousePointerClick, SearchX, TriangleAlert } from "lucide-react";
import { CaptureMenuProvider } from "@/components/capture-menu/capture-menu-provider";
import { PageContainer } from "@/components/layout/page-container";
import { StaleProvider } from "@/components/stale/stale-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { useAtlasJson } from "@/hooks/use-atlas-json";
import { ComponentSection } from "./components/component-section";
import { StateViewer } from "./components/state-viewer";
import { StatesHeader } from "./components/states-header";
import { StatesToolbar } from "./components/states-toolbar";
import { ALL, filterRows, groupByComponent, shotsOf, toRows, type Filters } from "./libs/states";

export const StatesView: FC = () => {
  const states = useAtlasJson<StatesJson>("states.json");
  // summary.json : date, adresse et densité des captures (facultatif pour cette vue).
  const summary = useAtlasJson<Summary>("summary.json");
  return (
    <PageContainer>
      {states.status === "loading" && (
        <EmptyState icon={<Spinner />} title="Loading states…" size="lg" />
      )}
      {states.status === "missing" && (
        <EmptyState
          icon={<MousePointerClick />}
          title="No states.json in this report"
          description="Run the capture with --states."
          size="lg"
        />
      )}
      {states.status === "error" && (
        <EmptyState
          tone="danger"
          icon={<TriangleAlert />}
          title="Could not load states.json"
          description={<span className="font-mono text-xs">{states.message}</span>}
          size="lg"
        />
      )}
      {states.status === "ready" && (
        <StaleProvider>
          <CaptureMenuProvider>
            <StatesContent
              data={states.data}
              summary={summary.status === "ready" ? summary.data : null}
            />
          </CaptureMenuProvider>
        </StaleProvider>
      )}
    </PageContainer>
  );
};

type ContentProps = { data: StatesJson; summary: Summary | null };

const StatesContent: FC<ContentProps> = ({ data, summary }) => {
  const rows = useMemo(() => toRows(data.items ?? []), [data]);
  const [filters, setFilters] = useState<Filters>({
    page: ALL,
    component: ALL,
    viewport: ALL,
    locale: ALL,
    persona: ALL,
    query: "",
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const scale = summary?.options.scale ?? 1;

  const visible = useMemo(() => filterRows(rows, filters), [rows, filters]);
  // La visionneuse parcourt les captures des lignes visibles, dans l'ordre de la page.
  const shots = useMemo(() => shotsOf(visible), [visible]);
  const index = shots.findIndex((s) => s.id === openId);
  const current = shots[index];

  const step = useCallback(
    (delta: number) => {
      if (index < 0) return;
      const next = shots[(index + delta + shots.length) % shots.length];
      if (next) setOpenId(next.id);
    },
    [index, shots],
  );
  const onPrev = useCallback(() => step(-1), [step]);
  const onNext = useCallback(() => step(1), [step]);
  const onClose = useCallback(() => setOpenId(null), []);

  return (
    <>
      <StatesHeader
        baseUrl={summary?.baseUrl}
        startedAt={summary?.startedAt}
        pages={data.pages ?? []}
        total={rows.length}
      />
      <StatesToolbar rows={rows} filters={filters} onChange={setFilters} />
      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="No element matches these filters"
          description="Clear a filter to see more."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {groupByComponent(visible).map(([component, list]) => (
            <ComponentSection
              key={component}
              component={component}
              rows={list}
              scale={scale}
              onOpen={setOpenId}
            />
          ))}
        </div>
      )}
      {current && (
        <StateViewer
          shot={current}
          position={`${index + 1} / ${shots.length}`}
          scale={scale}
          onPrev={onPrev}
          onNext={onNext}
          onClose={onClose}
        />
      )}
    </>
  );
};
