import type { FC } from "react";
import { frameSizes, groupOf, shotContext, shotId, shotTitle, statesOf, type Row } from "../libs/states";
import { StateCell } from "./state-cell";

type Props = { row: Row; scale: number; onOpen: (shotId: string) => void };

export const StateRow: FC<Props> = ({ row, scale, onOpen }) => {
  const frames = frameSizes(row);
  return (
    <article className="grid grid-cols-[16rem_1fr] gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 max-md:grid-cols-1">
      <div className="flex min-w-0 flex-col gap-1 text-[11px] text-neutral-500">
        <h3 className="font-mono text-xs break-words text-neutral-100">{row.label}</h3>
        {row.text && <p className="break-words text-neutral-400">“{row.text}”</p>}
        <p className="tabular-nums">
          {row.page.routeKey} · {row.locale} · {row.viewport}
        </p>
        {row.frame && <p className="break-words">In frame: {row.frame}</p>}
        {row.occurrences > 1 && <p className="tabular-nums">{row.occurrences} on this page</p>}
        {row.alsoOn.length > 0 && <p className="break-words">Also on: {row.alsoOn.join(", ")}</p>}
        {row.error && <p className="break-words text-amber-200/80">{row.error}</p>}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        {statesOf(row).map(([key, shot]) => (
          <StateCell
            key={key}
            state={key}
            shot={shot}
            frame={frames[groupOf(key)]}
            scale={scale}
            context={shotContext(row, key, shot)}
            title={shotTitle(row, key)}
            onOpen={() => onOpen(shotId(row, key))}
          />
        ))}
      </div>
    </article>
  );
};
