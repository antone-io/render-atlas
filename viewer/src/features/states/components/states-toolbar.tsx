import type { FC } from "react";
import { Toolbar, ToolbarSpacer } from "@/components/layout/toolbar";
import { RefreshAll } from "@/components/stale/refresh-all";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedFilter, type SegmentedOption } from "@/components/ui/segmented-filter";
import { Select } from "@/components/ui/select";
import { ALL, filterRows, uniqueSorted, type Filters, type Row } from "../libs/states";

type Props = { rows: Row[]; filters: Filters; onChange: (filters: Filters) => void };

/** Choix tirés de tous les types, compteurs des types que montrent les autres filtres. */
function segments(
  values: string[],
  counted: Row[],
  key: "viewport" | "locale" | "persona",
): SegmentedOption[] {
  return [
    { value: ALL, label: "All", count: counted.length },
    ...values.map((v) => ({
      value: v,
      label: v,
      count: counted.filter((r) => r[key] === v).length,
    })),
  ];
}

const options = (allLabel: string, values: string[]) => [
  { value: ALL, label: allLabel },
  ...values.map((v) => ({ value: v, label: v })),
];

export const StatesToolbar: FC<Props> = ({ rows, filters, onChange }) => {
  const pages = uniqueSorted(rows.flatMap((r) => [r.page.routeKey, ...r.alsoOn]));
  const components = uniqueSorted(rows.map((r) => r.component));
  const viewports = uniqueSorted(rows.map((r) => r.viewport));
  const locales = uniqueSorted(rows.map((r) => r.locale));
  const personas = uniqueSorted(rows.flatMap((r) => (r.persona ? [r.persona] : [])));
  return (
    <Toolbar sticky label="Filters">
      <Select
        label="Page"
        value={filters.page}
        options={options("All pages", pages)}
        onChange={(page) => onChange({ ...filters, page })}
        className="w-52"
      />
      <Select
        label="Component"
        value={filters.component}
        options={options("All components", components)}
        onChange={(component) => onChange({ ...filters, component })}
        className="w-52"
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
      {personas.length > 1 && (
        <SegmentedFilter
          label="Account"
          value={filters.persona}
          onChange={(persona) => onChange({ ...filters, persona })}
          options={segments(personas, filterRows(rows, filters, "persona"), "persona")}
        />
      )}
      {/* 0 : pas de badge « Outdated » ici, seulement l'avancée et l'erreur d'une page refaite. */}
      <RefreshAll count={0} />
      <ToolbarSpacer />
      <SearchInput
        value={filters.query}
        onChange={(query) => onChange({ ...filters, query })}
        placeholder="Filter elements"
      />
    </Toolbar>
  );
};
