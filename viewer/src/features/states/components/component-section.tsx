import type { FC } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Row } from "../libs/states";
import { StateRow } from "./state-row";

type Props = { component: string; rows: Row[]; scale: number; onOpen: (shotId: string) => void };

/** Une carte par composant, une ligne par type d'élément, séparées par un trait fin. */
export const ComponentSection: FC<Props> = ({ component, rows, scale, onOpen }) => (
  <Card
    title={<span className="font-mono">{component}</span>}
    actions={<Badge tone="neutral">{rows.length}</Badge>}
    flush
    wellClassName="divide-y divide-divider"
  >
    {rows.map((row) => (
      <StateRow key={row.id} row={row} scale={scale} onOpen={onOpen} />
    ))}
  </Card>
);
