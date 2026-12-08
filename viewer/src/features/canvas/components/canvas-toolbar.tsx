import type { FC } from "react";
import { SegmentedFilter } from "@/components/ui/segmented-filter";
import type { CanvasLayout } from "../libs/layout";
import { CanvasSearch } from "./canvas-search";

type Props = {
  startedAt: string;
  count: string;
  filters: { locale: string[]; viewport: string[] };
  layouts: CanvasLayout[];
  locale: string;
  viewport: string;
  onPick: (key: "locale" | "viewport", value: string) => void;
  query: string;
  onQuery: (query: string) => void;
  hitsText: string;
  onStep: (dir: number) => void;
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

/** Compte des pages d'un couple langue et écran (compteur des filtres). */
function pagesOf(layouts: CanvasLayout[], locale: string, viewport: string): number {
  return layouts.find((l) => l.locale === locale && l.viewport === viewport)?.sections.length ?? 0;
}

export const CanvasToolbar: FC<Props> = ({
  startedAt,
  count,
  filters,
  layouts,
  locale,
  viewport,
  onPick,
  query,
  onQuery,
  hitsText,
  onStep,
}) => (
  <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/[0.06] bg-neutral-950 px-4 py-2.5">
    <h1 className="text-[15px] font-semibold text-neutral-100">Canvas</h1>
    <span className="text-xs whitespace-nowrap text-neutral-500 tabular-nums">
      {startedAt ? `${formatDate(startedAt)} · ` : ""}
      {count}
    </span>
    {filters.locale.length > 1 && (
      <SegmentedFilter
        label="Locale"
        value={locale}
        onChange={(v) => onPick("locale", v)}
        options={filters.locale.map((v) => ({
          value: v,
          label: v,
          count: pagesOf(layouts, v, viewport),
        }))}
      />
    )}
    {filters.viewport.length > 1 && (
      <SegmentedFilter
        label="Viewport"
        value={viewport}
        onChange={(v) => onPick("viewport", v)}
        options={filters.viewport.map((v) => ({
          value: v,
          label: v,
          count: pagesOf(layouts, locale, v),
        }))}
      />
    )}
    <div className="ml-auto">
      <CanvasSearch value={query} onChange={onQuery} hitsText={hitsText} onStep={onStep} />
    </div>
  </div>
);
