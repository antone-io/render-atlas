"use client";

import { useCallback, useMemo, useState, type FC } from "react";
import { Camera, SearchX, TriangleAlert } from "lucide-react";
import type { Summary } from "@core/report/types";
import { CaptureMenuProvider } from "@/components/capture-menu/capture-menu-provider";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { useStale } from "@/components/stale/stale-context";
import { StaleProvider } from "@/components/stale/stale-provider";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { StatList } from "@/components/ui/stat-list";
import { formatDate } from "@/libs/format";
import { CaptureViewer } from "./components/capture-viewer";
import { GalleryToolbar } from "./components/gallery-toolbar";
import { RouteGroup } from "./components/route-group";
import { SkippedList } from "./components/skipped-list";
import { useSummary } from "./hooks/use-summary";
import {
  ALL,
  filterItems,
  formatDuration,
  groupItems,
  toItems,
  type Filters,
  type Item,
} from "./libs/items";
import { summaryStats } from "./libs/summary-stats";

export const Gallery: FC = () => {
  const state = useSummary();
  return (
    <PageContainer>
      {state.status === "loading" && (
        <EmptyState icon={<Spinner />} title="Loading report…" size="lg" />
      )}
      {state.status === "error" && (
        <EmptyState
          tone="danger"
          icon={<TriangleAlert />}
          title="Could not load the report"
          description={<span className="font-mono text-xs">{state.message}</span>}
          size="lg"
        />
      )}
      {state.status === "ready" && (
        <StaleProvider>
          <CaptureMenuProvider>
            <GalleryContent summary={state.summary} />
          </CaptureMenuProvider>
        </StaleProvider>
      )}
    </PageContainer>
  );
};

type ContentProps = { summary: Summary };

const GalleryContent: FC<ContentProps> = ({ summary }) => {
  const { ids: stale } = useStale();
  const items = useMemo(() => toItems(summary.results, stale), [summary, stale]);
  const [filters, setFilters] = useState<Filters>({
    status: ALL,
    viewport: ALL,
    locale: ALL,
    persona: ALL,
    query: "",
  });
  const [openId, setOpenId] = useState<string | null>(null);

  const visible = useMemo(() => filterItems(items, filters), [items, filters]);
  // La visionneuse ne parcourt que les captures visibles qui ont une image.
  const viewable = useMemo(() => visible.filter((item) => item.file), [visible]);
  const index = viewable.findIndex((item) => item.id === openId);
  const current = viewable[index];

  const step = useCallback(
    (delta: number) => {
      if (index < 0) return;
      const next = viewable[(index + delta + viewable.length) % viewable.length];
      if (next) setOpenId(next.id);
    },
    [index, viewable],
  );
  const onPrev = useCallback(() => step(-1), [step]);
  const onNext = useCallback(() => step(1), [step]);
  const onClose = useCallback(() => setOpenId(null), []);
  const onOpen = useCallback((item: Item) => setOpenId(item.id), []);

  return (
    <>
      <PageHeader
        icon={<Camera />}
        eyebrow="Render Atlas"
        title={<span className="font-mono">{summary.baseUrl}</span>}
        description={
          <>
            {formatDate(summary.startedAt)} <span className="text-neutral-700">·</span>{" "}
            {formatDuration(summary.durationMs)}
          </>
        }
        actions={<StatList items={summaryStats(summary, items.length)} />}
      />
      {summary.interrupted && (
        <Callout tone="warning" title="This capture was stopped before the end.">
          Only the captures taken before the stop are here.
        </Callout>
      )}
      <GalleryToolbar items={items} filters={filters} onChange={setFilters} />
      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="No capture matches these filters"
          description="Clear a filter to see more."
        />
      ) : (
        groupItems(visible).map(([group, list]) => (
          <RouteGroup key={group} name={group} items={list} onOpen={onOpen} />
        ))
      )}
      <SkippedList skipped={summary.skipped} />
      {current && (
        <CaptureViewer
          item={current}
          position={`${index + 1} / ${viewable.length}`}
          onPrev={onPrev}
          onNext={onNext}
          onClose={onClose}
        />
      )}
    </>
  );
};
