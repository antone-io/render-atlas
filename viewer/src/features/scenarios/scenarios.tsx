"use client";

import { useCallback, useMemo, useState, type FC } from "react";
import type { ScenariosReport } from "@core/report/scenarios-types";
import { CaptureMenuProvider } from "@/components/capture-menu/capture-menu-provider";
import { useAtlasJson } from "@/hooks/use-atlas-json";
import { RouteSection } from "./components/route-section";
import { ScenariosHeader } from "./components/scenarios-header";
import { ScenariosState } from "./components/scenarios-state";
import { ScenariosToolbar } from "./components/scenarios-toolbar";
import { ShotViewer, type ViewerShot } from "./components/shot-viewer";
import { ALL, filterRows, groupRows, toRows, type Filters, type Row } from "./libs/rows";

export const Scenarios: FC = () => {
  const state = useAtlasJson<ScenariosReport>("scenarios.json");
  return (
    <main className="mx-auto max-w-[1600px] px-6 py-8">
      {state.status === "loading" && <ScenariosState kind="loading" />}
      {state.status === "missing" && <ScenariosState kind="missing" />}
      {state.status === "error" && <ScenariosState kind="error" message={state.message} />}
      {state.status === "ready" &&
        (state.data.scenarios?.length ? (
          <CaptureMenuProvider>
            <ScenariosContent report={state.data} />
          </CaptureMenuProvider>
        ) : (
          <ScenariosState
            kind="missing"
            message="No route of this run has a scenario in the config."
          />
        ))}
    </main>
  );
};

type ContentProps = { report: ScenariosReport };

const ScenariosContent: FC<ContentProps> = ({ report }) => {
  const rows = useMemo(() => toRows(report.scenarios), [report]);
  const [filters, setFilters] = useState<Filters>({
    page: ALL,
    status: ALL,
    viewport: ALL,
    locale: ALL,
    query: "",
  });
  const [open, setOpen] = useState<string | null>(null);

  const visible = useMemo(() => filterRows(rows, filters), [rows, filters]);
  // La visionneuse parcourt les captures des lignes visibles, dans l'ordre de la page.
  const shots = useMemo<ViewerShot[]>(
    () => visible.flatMap((row) => row.shots.map((shot) => ({ row, shot }))),
    [visible],
  );
  const index = shots.findIndex((s) => `${s.row.id}|${s.shot.file}` === open);
  const current = shots[index];

  const step = useCallback(
    (delta: number) => {
      const next = shots[(index + delta + shots.length) % shots.length];
      if (index >= 0 && next) setOpen(`${next.row.id}|${next.shot.file}`);
    },
    [index, shots],
  );
  const onPrev = useCallback(() => step(-1), [step]);
  const onNext = useCallback(() => step(1), [step]);
  const onClose = useCallback(() => setOpen(null), []);
  const onOpen = useCallback(
    (row: Row, shot: number) => setOpen(`${row.id}|${row.shots[shot]?.file}`),
    [],
  );

  return (
    <div className="space-y-6">
      <ScenariosHeader rows={rows} />
      <ScenariosToolbar rows={rows} filters={filters} onChange={setFilters} />
      {visible.length === 0 ? (
        <ScenariosState kind="empty" />
      ) : (
        <div className="space-y-10">
          {groupRows(visible).map(([routeKey, list]) => (
            <RouteSection key={routeKey} routeKey={routeKey} rows={list} onOpen={onOpen} />
          ))}
        </div>
      )}
      {current && (
        <ShotViewer
          current={current}
          position={`${index + 1} / ${shots.length}`}
          onPrev={onPrev}
          onNext={onNext}
          onClose={onClose}
        />
      )}
    </div>
  );
};
