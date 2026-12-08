import type { FC } from "react";
import type { Row } from "../libs/states";
import { StateRow } from "./state-row";

type Props = { component: string; rows: Row[]; scale: number; onOpen: (shotId: string) => void };

export const ComponentSection: FC<Props> = ({ component, rows, scale, onOpen }) => (
  <section className="space-y-3">
    <h2 className="flex items-baseline gap-2 text-sm font-medium text-neutral-300">
      <span className="font-mono">{component}</span>
      <span className="text-xs text-neutral-600 tabular-nums">{rows.length}</span>
    </h2>
    <div className="space-y-2">
      {rows.map((row) => (
        <StateRow key={row.id} row={row} scale={scale} onOpen={onOpen} />
      ))}
    </div>
  </section>
);
