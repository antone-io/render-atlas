import type { FC } from "react";
import { MousePointerClick } from "lucide-react";
import type { StatesPage } from "@core/report/states-types";

type Props = { baseUrl?: string; startedAt?: string; pages: StatesPage[]; total: number };

function formatDate(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export const StatesHeader: FC<Props> = ({ baseUrl, startedAt, pages, total }) => {
  const truncated = pages.filter((p) => p.truncated).length;
  const seconds = Math.round(pages.reduce((n, p) => n + (p.ms ?? 0), 0) / 1000);
  const stats = [
    { label: "Element types", value: total, tone: "text-neutral-100" },
    { label: "Pages", value: pages.length, tone: "text-neutral-300" },
    { label: "Time", value: `${seconds} s`, tone: "text-neutral-300" },
    { label: "At limit", value: truncated, tone: truncated ? "text-amber-300" : "text-neutral-500" },
  ];
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/[0.06] pb-6">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-neutral-500 uppercase">
          <MousePointerClick className="size-3.5" aria-hidden />
          Interaction states
        </div>
        <h1 className="truncate font-mono text-lg font-medium text-neutral-100">{baseUrl ?? "Report"}</h1>
        {startedAt && <p className="text-sm text-neutral-500">{formatDate(startedAt)}</p>}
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
