import type { FC } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Item } from "../libs/items";
import { CaptureCard } from "./capture-card";

type Props = { name: string; items: Item[]; onOpen: (item: Item) => void };

export const RouteGroup: FC<Props> = ({ name, items, onOpen }) => (
  <Card
    title={<span className="font-mono">/{name === "root" ? "" : name}</span>}
    actions={<Badge tone="neutral">{items.length}</Badge>}
    wellClassName="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4"
  >
    {items.map((item) => (
      <CaptureCard key={item.id} item={item} onOpen={onOpen} />
    ))}
  </Card>
);
