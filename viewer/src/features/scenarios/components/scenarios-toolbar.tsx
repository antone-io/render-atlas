import type { FC, ReactNode } from "react";
import { Toolbar, ToolbarSpacer } from "@/components/layout/toolbar";
import { RefreshAll } from "@/components/stale/refresh-all";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedFilter, type SegmentedOption } from "@/components/ui/segmented-filter";
import { Select } from "@/components/ui/select";
import { StatusDot } from "@/components/ui/status-dot";
import {
  ALL,
  fieldChoices,
  routeLabel,
  statusChoices,
  uniqueValues,
  type FilterChoices,
  type Filters,
} from "../libs/filters";
import type { Row } from "../libs/rows";
import { ERRORS } from "../libs/step-errors";

type Props = { rows: Row[]; filters: Filters; onChange: (filters: Filters) => void };

const STATUS_LABEL: Record<string, ReactNode> = {
  ok: (
    <>
      <StatusDot tone="success" />
      OK
    </>
  ),
  failed: (
    <>
      <StatusDot tone="danger" />
      Failed
    </>
  ),
  [ERRORS]: (
    <>
      <StatusDot tone="warning" />
      Errors
    </>
  ),
};

function options(
  { values, counts, total }: FilterChoices,
  label: (v: string) => ReactNode = (v) => v,
): SegmentedOption[] {
  return [
    { value: ALL, label: "All", count: total },
    ...values.map((v) => ({ value: v, label: label(v), count: counts.get(v) ?? 0 })),
  ];
}

export const ScenariosToolbar: FC<Props> = ({ rows, filters, onChange }) => {
  const pages = uniqueValues(rows, "routeKey");
  const viewports = fieldChoices(rows, filters, "viewport");
  const locales = fieldChoices(rows, filters, "locale");
  const personas = fieldChoices(rows, filters, "persona");

  return (
    <Toolbar sticky label="Filters">
      {pages.length > 1 && (
        <Select
          label="Page"
          value={filters.page}
          onChange={(page) => onChange({ ...filters, page })}
          options={[
            { value: ALL, label: "All pages" },
            ...pages.map((page) => ({
              value: page,
              label: <span className="font-mono">{routeLabel(page)}</span>,
            })),
          ]}
          className="w-56 max-w-72"
        />
      )}
      <SegmentedFilter
        label="Status"
        value={filters.status}
        onChange={(status) => onChange({ ...filters, status })}
        options={options(statusChoices(rows, filters), (s) => STATUS_LABEL[s])}
      />
      {viewports.values.length > 1 && (
        <SegmentedFilter
          label="Viewport"
          value={filters.viewport}
          onChange={(viewport) => onChange({ ...filters, viewport })}
          options={options(viewports)}
        />
      )}
      {locales.values.length > 1 && (
        <SegmentedFilter
          label="Locale"
          value={filters.locale}
          onChange={(locale) => onChange({ ...filters, locale })}
          options={options(locales)}
        />
      )}
      {personas.values.length > 1 && (
        <SegmentedFilter
          label="Account"
          value={filters.persona}
          onChange={(persona) => onChange({ ...filters, persona })}
          options={options(personas)}
        />
      )}
      {/* 0 : pas de badge « Outdated » ici, seulement l'avancée et l'erreur d'une page refaite. */}
      <RefreshAll count={0} />
      <ToolbarSpacer />
      <SearchInput
        value={filters.query}
        onChange={(query) => onChange({ ...filters, query })}
        placeholder="Search scenarios"
      />
    </Toolbar>
  );
};
