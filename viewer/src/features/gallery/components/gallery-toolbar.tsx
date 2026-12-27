import type { FC, ReactNode } from "react";
import { STATUS } from "@core/report/status";
import { Toolbar, ToolbarSpacer } from "@/components/layout/toolbar";
import { RefreshAll } from "@/components/stale/refresh-all";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedFilter, type SegmentedOption } from "@/components/ui/segmented-filter";
import { StatusDot } from "@/components/ui/status-dot";
import {
  ALL,
  OUTDATED,
  STATUS_ORDER,
  countBy,
  filterItems,
  uniqueValues,
  type Filters,
  type Item,
} from "../libs/items";

type Props = { items: Item[]; filters: Filters; onChange: (filters: Filters) => void };

function options(
  values: string[],
  counts: Map<string, number>,
  total: number,
  label: (v: string) => ReactNode = (v) => v,
): SegmentedOption[] {
  return [
    { value: ALL, label: "All", count: total },
    ...values.map((v) => ({ value: v, label: label(v), count: counts.get(v) ?? 0 })),
  ];
}

export const GalleryToolbar: FC<Props> = ({ items, filters, onChange }) => {
  const byStatus = filterItems(items, filters, "status");
  const byViewport = filterItems(items, filters, "viewport");
  const byLocale = filterItems(items, filters, "locale");
  const byPersona = filterItems(items, filters, "persona");
  const byCode = filterItems(items, filters, "code");
  const stale = items.filter((i) => i.stale).length;
  const statuses = STATUS_ORDER.filter((s) => items.some((item) => item.state === s));
  const viewports = uniqueValues(items, "viewport");
  const locales = uniqueValues(items, "locale");
  const personas = uniqueValues(items, "persona");

  return (
    <Toolbar sticky label="Filters">
      <SegmentedFilter
        label="Status"
        value={filters.status}
        onChange={(status) => onChange({ ...filters, status })}
        options={options(
          statuses,
          countBy(byStatus, (i) => i.state),
          byStatus.length,
          (s) => {
            const meta = STATUS[s as keyof typeof STATUS];
            return (
              <>
                <StatusDot tone={meta.tone} />
                {meta.label}
              </>
            );
          },
        )}
      />
      {viewports.length > 1 && (
        <SegmentedFilter
          label="Viewport"
          value={filters.viewport}
          onChange={(viewport) => onChange({ ...filters, viewport })}
          options={options(
            viewports,
            countBy(byViewport, (i) => i.viewport),
            byViewport.length,
          )}
        />
      )}
      {locales.length > 1 && (
        <SegmentedFilter
          label="Locale"
          value={filters.locale}
          onChange={(locale) => onChange({ ...filters, locale })}
          options={options(
            locales,
            countBy(byLocale, (i) => i.locale),
            byLocale.length,
          )}
        />
      )}
      {personas.length > 1 && (
        <SegmentedFilter
          label="Account"
          value={filters.persona}
          onChange={(persona) => onChange({ ...filters, persona })}
          options={options(
            personas,
            countBy(byPersona, (i) => i.persona ?? ""),
            byPersona.length,
          )}
        />
      )}
      {(stale > 0 || filters.code === OUTDATED) && (
        <SegmentedFilter
          label="Code changes"
          value={filters.code ?? ALL}
          onChange={(code) => onChange({ ...filters, code })}
          options={[
            { value: ALL, label: "All", count: byCode.length },
            {
              value: OUTDATED,
              label: "Outdated",
              count: byCode.filter((i) => i.stale).length,
            },
          ]}
        />
      )}
      <RefreshAll count={stale} />
      <ToolbarSpacer />
      <SearchInput
        value={filters.query}
        onChange={(query) => onChange({ ...filters, query })}
        placeholder="Search routes"
      />
    </Toolbar>
  );
};
