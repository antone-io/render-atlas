"use client";

import { useMemo, useState, type FC } from "react";
import { SearchX } from "lucide-react";
import type { ScenariosReport } from "@core/report/scenarios-types";
import { EmptyState } from "@/components/ui/empty-state";
import { useShotViewer } from "../hooks/use-shot-viewer";
import { EMPTY_FILTERS, filterRows, groupRows, type Filters } from "../libs/filters";
import { toRows } from "../libs/rows";
import { RouteSection } from "./route-section";
import { ScenariosHeader } from "./scenarios-header";
import { ScenariosToolbar } from "./scenarios-toolbar";
import { ShotViewer } from "./shot-viewer";

type Props = { report: ScenariosReport };

/** Vue prête : en-tête, filtres, une carte par route, visionneuse. Enfant direct du PageContainer. */
export const ScenariosContent: FC<Props> = ({ report }) => {
  const rows = useMemo(() => toRows(report.scenarios), [report]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const visible = useMemo(() => filterRows(rows, filters), [rows, filters]);
  const viewer = useShotViewer(visible);

  return (
    <>
      <ScenariosHeader rows={rows} />
      <ScenariosToolbar rows={rows} filters={filters} onChange={setFilters} />
      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="No scenario matches these filters"
          description="Clear a filter to see more."
        />
      ) : (
        groupRows(visible).map(([routeKey, list]) => (
          <RouteSection key={routeKey} routeKey={routeKey} rows={list} onOpen={viewer.onOpen} />
        ))
      )}
      {viewer.current && (
        <ShotViewer
          current={viewer.current}
          position={viewer.position}
          onPrev={viewer.onPrev}
          onNext={viewer.onNext}
          onClose={viewer.onClose}
        />
      )}
    </>
  );
};
