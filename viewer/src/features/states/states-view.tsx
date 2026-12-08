"use client";

import { useCallback, useMemo, useState, type FC } from "react";
import type { StatesJson } from "@core/report/states-types";
import type { Summary } from "@core/report/types";
import { CaptureMenuProvider } from "@/components/capture-menu/capture-menu-provider";
import { useAtlasJson } from "@/hooks/use-atlas-json";
import { ComponentSection } from "./components/component-section";
import { StateViewer } from "./components/state-viewer";
import { StatesNotice } from "./components/states-notice";
import { StatesHeader } from "./components/states-header";
import { StatesToolbar } from "./components/states-toolbar";
import { ALL, filterRows, groupByComponent, shotsOf, toRows, type Filters } from "./libs/states";

export const StatesView: FC = () => {
  const states = useAtlasJson<StatesJson>("states.json");
  // summary.json : date, adresse et densité des captures (facultatif pour cette vue).
  const summary = useAtlasJson<Summary>("summary.json");
  return (
    <main className="mx-auto max-w-[1600px] px-6 py-8">
      {states.status === "loading" && <StatesNotice kind="loading" text="Loading states…" />}
      {states.status === "missing" && <StatesNotice kind="empty" text="No states.json in this report: run the capture with --states" />}
      {states.status === "error" && <StatesNotice kind="error" text="Could not load states.json" detail={states.message} />}
      {states.status === "ready" && (
        <CaptureMenuProvider>
          <StatesContent data={states.data} summary={summary.status === "ready" ? summary.data : null} />
        </CaptureMenuProvider>
      )}
    </main>
  );
};

type ContentProps = { data: StatesJson; summary: Summary | null };

const StatesContent: FC<ContentProps> = ({ data, summary }) => {
  const rows = useMemo(() => toRows(data.items ?? []), [data]);
  const [filters, setFilters] = useState<Filters>({ page: ALL, component: ALL, viewport: ALL, locale: ALL, query: "" });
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
    <div className="space-y-6">
      <StatesHeader baseUrl={summary?.baseUrl} startedAt={summary?.startedAt} pages={data.pages ?? []} total={rows.length} />
      <StatesToolbar rows={rows} filters={filters} onChange={setFilters} />
      {visible.length === 0 ? (
        <StatesNotice kind="empty" text="No element matches these filters" />
      ) : (
        <div className="space-y-10">
          {groupByComponent(visible).map(([component, list]) => (
            <ComponentSection key={component} component={component} rows={list} scale={scale} onOpen={setOpenId} />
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
    </div>
  );
};
