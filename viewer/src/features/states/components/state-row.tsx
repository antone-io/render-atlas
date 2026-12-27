import type { FC } from "react";
import { elementTitle } from "@/libs/element-label";
import {
  frameSizes,
  groupOf,
  pageOf,
  shotContext,
  shotId,
  shotTitle,
  statesOf,
  type Row,
} from "../libs/states";
import { StateCell } from "./state-cell";

type Props = { row: Row; scale: number; onOpen: (shotId: string) => void };

export const StateRow: FC<Props> = ({ row, scale, onOpen }) => {
  const frames = frameSizes(row);
  const { name, detail } = elementTitle(row);
  return (
    <article className="grid grid-cols-[16rem_1fr] gap-4 p-4 max-md:grid-cols-1">
      <div className="flex min-w-0 flex-col gap-1 text-2xs text-fg-faint">
        <h3 className="font-mono text-xs break-words text-fg">{name}</h3>
        {detail && <p className="break-words text-fg-dim">{detail}</p>}
        <p className="tabular-nums">
          {row.page.routeKey} · {row.persona ? `${row.persona} · ` : ""}
          {row.locale} · {row.viewport}
        </p>
        {row.frame && <p className="break-words">In frame: {row.frame}</p>}
        {row.occurrences > 1 && <p className="tabular-nums">{row.occurrences} on this page</p>}
        {row.alsoOn.length > 0 && <p className="break-words">Also on: {row.alsoOn.join(", ")}</p>}
        {row.error && <p className="break-words text-warning">{row.error}</p>}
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
            pageId={pageOf(row)}
            onOpen={() => onOpen(shotId(row, key))}
          />
        ))}
      </div>
    </article>
  );
};
