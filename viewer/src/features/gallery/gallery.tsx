"use client";

import { useCallback, useMemo, useState, type FC } from "react";
import type { Summary } from "@core/report/types";
import { CaptureMenuProvider } from "@/components/capture-menu/capture-menu-provider";
import { CaptureViewer } from "./components/capture-viewer";
import { GalleryState } from "./components/gallery-state";
import { GalleryToolbar } from "./components/gallery-toolbar";
import { RouteGroup } from "./components/route-group";
import { SkippedList } from "./components/skipped-list";
import { SummaryHeader } from "./components/summary-header";
import { useSummary } from "./hooks/use-summary";
import { ALL, filterItems, groupItems, toItems, type Filters, type Item } from "./libs/items";

export const Gallery: FC = () => {
  const state = useSummary();
  return (
    <main className="mx-auto max-w-[1600px] px-6 py-8">
      {state.status === "loading" && <GalleryState kind="loading" />}
      {state.status === "error" && <GalleryState kind="error" message={state.message} />}
      {state.status === "ready" && (
        <CaptureMenuProvider>
          <GalleryContent summary={state.summary} />
        </CaptureMenuProvider>
      )}
    </main>
  );
};

type ContentProps = { summary: Summary };

const GalleryContent: FC<ContentProps> = ({ summary }) => {
  const items = useMemo(() => toItems(summary.results), [summary]);
  const [filters, setFilters] = useState<Filters>({ status: ALL, viewport: ALL, locale: ALL, query: "" });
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
    <div className="space-y-6">
      <SummaryHeader summary={summary} total={items.length} />
      <GalleryToolbar items={items} filters={filters} onChange={setFilters} />
      {visible.length === 0 ? (
        <GalleryState kind="empty" />
      ) : (
        <div className="space-y-10">
          {groupItems(visible).map(([group, list]) => (
            <RouteGroup key={group} name={group} items={list} onOpen={onOpen} />
          ))}
        </div>
      )}
      <SkippedList skipped={summary.skipped} />
      {current && <CaptureViewer item={current} position={`${index + 1} / ${viewable.length}`} onPrev={onPrev} onNext={onNext} onClose={onClose} />}
    </div>
  );
};
