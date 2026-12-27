import type { FC } from "react";
import { Toolbar, ToolbarSpacer } from "@/components/layout/toolbar";
import { RefreshAll } from "@/components/stale/refresh-all";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedFilter } from "@/components/ui/segmented-filter";

type Props = {
  count: string;
  /** Images obsolètes : rien à montrer à 0, sauf si le filtre est choisi. */
  stale: number;
  outdated: boolean;
  onOutdated: (on: boolean) => void;
  query: string;
  onQuery: (query: string) => void;
  hitsText: string;
  onStep: (dir: number) => void;
};

/** Barre du canevas : titre, nombre d'images, images obsolètes, recherche. */
export const CanvasToolbar: FC<Props> = ({
  count,
  stale,
  outdated,
  onOutdated,
  query,
  onQuery,
  hitsText,
  onStep,
}) => (
  <Toolbar
    label="Canvas"
    className="shrink-0 gap-x-3 border-b border-chrome-border bg-app px-4 py-2.5 sm:px-6"
  >
    <h1 className="text-ui font-semibold text-fg">Canvas</h1>
    <Badge tone="neutral" className="tabular-nums">
      {count}
    </Badge>
    {(stale > 0 || outdated) && (
      <SegmentedFilter
        label="Code changes"
        value={outdated ? "outdated" : "all"}
        onChange={(value) => onOutdated(value === "outdated")}
        options={[
          { value: "all", label: "All" },
          { value: "outdated", label: "Outdated", count: stale },
        ]}
      />
    )}
    <RefreshAll count={stale} />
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
