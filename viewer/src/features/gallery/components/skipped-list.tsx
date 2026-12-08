import type { FC } from "react";
import type { SkippedRoute } from "@core/report/types";

type Props = { skipped: SkippedRoute[] };

export const SkippedList: FC<Props> = ({ skipped }) => {
  if (!skipped.length) return null;
  return (
    <section className="space-y-3 border-t border-white/[0.06] pt-6">
      <h2 className="flex items-baseline gap-2 text-sm font-medium text-neutral-300">
        Skipped routes <span className="text-xs text-neutral-600 tabular-nums">{skipped.length}</span>
      </h2>
      <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-white/[0.02]">
        {skipped.map((s) => (
          <li key={s.route} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
            <span className="font-mono text-[13px] text-neutral-200">{s.route}</span>
            <span className="text-xs text-neutral-500">{s.reason}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};
