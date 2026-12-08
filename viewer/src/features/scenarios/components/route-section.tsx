import type { FC } from "react";
import type { Row } from "../libs/rows";
import { ScenarioRow } from "./scenario-row";

type Props = { routeKey: string; rows: Row[]; onOpen: (row: Row, shot: number) => void };

export const RouteSection: FC<Props> = ({ routeKey, rows, onOpen }) => (
  <section className="space-y-3">
    <h2 className="flex items-baseline gap-2 text-sm font-medium text-neutral-300">
      <span className="font-mono">{rows[0]?.route ?? routeKey}</span>
      <span className="text-xs text-neutral-600 tabular-nums">{rows.length}</span>
    </h2>
    <div className="flex flex-col gap-2">
      {rows.map((row) => (
        <ScenarioRow key={row.id} row={row} onOpen={onOpen} />
      ))}
    </div>
  </section>
);
