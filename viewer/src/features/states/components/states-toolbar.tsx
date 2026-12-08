import type { FC } from "react";
import { SegmentedFilter, type SegmentedOption } from "@/components/ui/segmented-filter";
import { ALL, filterRows, uniqueSorted, type Filters, type Row } from "../libs/states";
import { SelectFilter } from "./select-filter";
import { StatesSearch } from "./states-search";

type Props = { rows: Row[]; filters: Filters; onChange: (filters: Filters) => void };

/** Choix tirés de tous les types, compteurs des types que montrent les autres filtres. */
function segments(values: string[], counted: Row[], key: "viewport" | "locale"): SegmentedOption[] {
  return [
    { value: ALL, label: "All", count: counted.length },
    ...values.map((v) => ({ value: v, label: v, count: counted.filter((r) => r[key] === v).length })),
  ];
}

export const StatesToolbar: FC<Props> = ({ rows, filters, onChange }) => {
  const pages = uniqueSorted(rows.flatMap((r) => [r.page.routeKey, ...r.alsoOn]));
  const components = uniqueSorted(rows.map((r) => r.component));
  const viewports = uniqueSorted(rows.map((r) => r.viewport));
  const locales = uniqueSorted(rows.map((r) => r.locale));
  return (
    <div className="sticky top-11 z-10 -mx-6 flex flex-wrap items-center gap-2 border-b border-white/[0.06] bg-neutral-950/85 px-6 py-3 backdrop-blur">
      <SelectFilter label="Page" allLabel="All pages" value={filters.page} values={pages} onChange={(page) => onChange({ ...filters, page })} />
      <SelectFilter
        label="Component"
        allLabel="All components"
        value={filters.component}
        values={components}
        onChange={(component) => onChange({ ...filters, component })}
      />
      {viewports.length > 1 && (
        <SegmentedFilter
          label="Viewport"
          value={filters.viewport}
          onChange={(viewport) => onChange({ ...filters, viewport })}
          options={segments(viewports, filterRows(rows, filters, "viewport"), "viewport")}
        />
      )}
      {locales.length > 1 && (
        <SegmentedFilter
          label="Locale"
          value={filters.locale}
          onChange={(locale) => onChange({ ...filters, locale })}
          options={segments(locales, filterRows(rows, filters, "locale"), "locale")}
        />
      )}
      <div className="ml-auto w-full sm:w-auto">
        <StatesSearch value={filters.query} onChange={(query) => onChange({ ...filters, query })} />
      </div>
    </div>
  );
};
