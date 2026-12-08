import type { FC } from "react";
import { Camera } from "lucide-react";
import type { Summary } from "@core/report/types";
import { formatDate, formatDuration } from "../libs/items";

type Props = { summary: Summary; total: number };

export const SummaryHeader: FC<Props> = ({ summary, total }) => {
  const stats = [
    { label: "Captures", value: total, tone: "text-neutral-100" },
    { label: "OK", value: summary.counts.ok, tone: "text-emerald-300" },
    { label: "Failed", value: summary.counts.failed, tone: summary.counts.failed ? "text-rose-300" : "text-neutral-500" },
    { label: "Loading", value: summary.counts.loading, tone: summary.counts.loading ? "text-amber-300" : "text-neutral-500" },
    { label: "Skipped", value: summary.counts.skipped, tone: "text-neutral-400" },
  ];
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/[0.06] pb-6">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-neutral-500 uppercase">
          <Camera className="size-3.5" aria-hidden />
          Render Atlas
        </div>
        <h1 className="truncate font-mono text-lg font-medium text-neutral-100">{summary.baseUrl}</h1>
        <p className="text-sm text-neutral-500">
          {formatDate(summary.startedAt)} <span className="text-neutral-700">·</span> {formatDuration(summary.durationMs)}
        </p>
      </div>
      <dl className="flex divide-x divide-white/[0.06] rounded-lg border border-white/[0.06] bg-white/[0.02]">
        {stats.map((stat) => (
          <div key={stat.label} className="px-4 py-2">
            <dt className="text-[11px] text-neutral-500">{stat.label}</dt>
            <dd className={`text-base font-medium tabular-nums ${stat.tone}`}>{stat.value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
};
