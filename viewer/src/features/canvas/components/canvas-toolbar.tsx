import type { FC } from "react";
import { Toolbar, ToolbarSpacer } from "@/components/layout/toolbar";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedFilter } from "@/components/ui/segmented-filter";
import { formatDate } from "@/libs/format";
import { pagesOf } from "../libs/filters";
import type { CanvasLayout } from "../libs/layout";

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

/** Barre du canevas : titre, compteur, filtres langue et écran, recherche. */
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
  <Toolbar
    label="Canvas filters"
    className="shrink-0 gap-x-4 border-b border-chrome-border bg-app px-4 py-2.5 sm:px-6"
  >
    <h1 className="text-ui font-semibold text-fg">Canvas</h1>
    <span className="text-2xs whitespace-nowrap text-fg-faint tabular-nums">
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
    <ToolbarSpacer />
    <SearchInput
      value={query}
      onChange={onQuery}
      placeholder="Search captures"
      clearOnEscape={false}
      trailing={hitsText}
      reserveTrailing
      onKeyDown={(event) => {
        // Entrée : résultat suivant, Maj+Entrée : précédent.
        if (event.key !== "Enter") return;
        event.preventDefault();
        onStep(event.shiftKey ? -1 : 1);
      }}
    />
  </Toolbar>
);
