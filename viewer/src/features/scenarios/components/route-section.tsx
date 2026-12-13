import type { FC } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Row } from "../libs/rows";
import { ScenarioRow } from "./scenario-row";

type Props = { routeKey: string; rows: Row[]; onOpen: (row: Row, shot: number) => void };

/** Une carte par route : ses scénarios en lignes séparées dans le puits. */
export const RouteSection: FC<Props> = ({ routeKey, rows, onOpen }) => (
  <Card
    title={<span className="font-mono">{rows[0]?.route ?? routeKey}</span>}
    actions={<Badge tone="neutral">{rows.length}</Badge>}
    flush
    wellClassName="divide-y divide-divider"
  >
    {rows.map((row) => (
      <ScenarioRow key={row.id} row={row} onOpen={onOpen} />
    ))}
  </Card>
);
