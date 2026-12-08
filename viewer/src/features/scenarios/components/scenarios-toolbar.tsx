import type { FC, ReactNode } from "react";
import { SegmentedFilter, type SegmentedOption } from "@/components/ui/segmented-filter";
import { StatusDot } from "@/components/ui/status-dot";
import { ALL, countBy, filterRows, uniqueValues, type Filters, type Row } from "../libs/rows";
import { ERRORS, stepErrorCount } from "../libs/step-errors";
import { ScenarioSearch } from "./scenario-search";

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

export const ScenariosToolbar: FC<Props> = ({ rows, filters, onChange }) => {
  const byStatus = filterRows(rows, filters, "status");
  const byViewport = filterRows(rows, filters, "viewport");
  const byLocale = filterRows(rows, filters, "locale");
  const pages = uniqueValues(rows, "routeKey");
  const statuses = ["ok", "failed"].filter((s) => rows.some((r) => r.status === s));
  // « Errors » recoupe ok et failed : compté à part, montré seulement s'il sert.
  const statusCounts = countBy(byStatus, (r) => r.status);
  statusCounts.set(ERRORS, byStatus.filter((r) => stepErrorCount(r.steps) > 0).length);
  if (rows.some((r) => stepErrorCount(r.steps) > 0)) statuses.push(ERRORS);
  const viewports = uniqueValues(rows, "viewport");
  const locales = uniqueValues(rows, "locale");

  return (
    <div className="sticky top-11 z-10 -mx-6 flex flex-wrap items-center gap-2 border-b border-white/[0.06] bg-neutral-950/85 px-6 py-3 backdrop-blur">
      {pages.length > 1 && (
        <select
          aria-label="Page"
          value={filters.page}
          onChange={(event) => onChange({ ...filters, page: event.target.value })}
          className="h-8 max-w-72 rounded-lg border border-white/10 bg-neutral-900 px-2 font-mono text-xs text-neutral-200 focus:border-white/20 focus:outline-none"
        >
          <option value={ALL}>All pages</option>
          {pages.map((page) => (
            <option key={page} value={page}>
              /{page === "index" ? "" : page}
            </option>
          ))}
        </select>
      )}
      <SegmentedFilter
        label="Status"
        value={filters.status}
        onChange={(status) => onChange({ ...filters, status })}
        options={options(statuses, statusCounts, byStatus.length, (s) => STATUS_LABEL[s])}
      />
      {viewports.length > 1 && (
        <SegmentedFilter
          label="Viewport"
          value={filters.viewport}
          onChange={(viewport) => onChange({ ...filters, viewport })}
          options={options(
            viewports,
            countBy(byViewport, (r) => r.viewport),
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
            countBy(byLocale, (r) => r.locale),
            byLocale.length,
          )}
        />
      )}
      <div className="ml-auto w-full sm:w-auto">
        <ScenarioSearch
          value={filters.query}
          onChange={(query) => onChange({ ...filters, query })}
        />
      </div>
    </div>
  );
};
