import type { FC } from "react";
import { Clapperboard } from "lucide-react";
import type { Row } from "../libs/rows";

type Props = { rows: Row[] };

export const ScenariosHeader: FC<Props> = ({ rows }) => {
  const failed = rows.filter((r) => r.status !== "ok").length;
  const captures = rows.reduce((n, r) => n + r.shots.length, 0);
  const blocked = new Set(rows.flatMap((r) => r.blocked)).size;
  const stats = [
    { label: "Scenarios", value: rows.length, tone: "text-neutral-100" },
    { label: "OK", value: rows.length - failed, tone: "text-emerald-300" },
    { label: "Failed", value: failed, tone: failed ? "text-rose-300" : "text-neutral-500" },
    { label: "Captures", value: captures, tone: "text-neutral-100" },
    {
      label: "Writes blocked",
      value: blocked,
      tone: blocked ? "text-sky-300" : "text-neutral-500",
    },
  ];
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/[0.06] pb-6">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-neutral-500 uppercase">
          <Clapperboard className="size-3.5" aria-hidden />
          Scenarios
        </div>
        <h1 className="text-lg font-medium text-neutral-100">Scripted interactions</h1>
        <p className="text-sm text-neutral-500">
          Each scenario starts from a fresh page. Writes (mutations, form posts) are blocked.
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
