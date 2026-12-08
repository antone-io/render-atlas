import type { FC } from "react";
import type { Item } from "../libs/items";
import { CaptureCard } from "./capture-card";

type Props = { name: string; items: Item[]; onOpen: (item: Item) => void };

export const RouteGroup: FC<Props> = ({ name, items, onOpen }) => (
  <section className="space-y-3">
    <h2 className="flex items-baseline gap-2 text-sm font-medium text-neutral-300">
      <span className="font-mono">/{name === "root" ? "" : name}</span>
      <span className="text-xs text-neutral-600 tabular-nums">{items.length}</span>
    </h2>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
      {items.map((item) => (
        <CaptureCard key={item.id} item={item} onOpen={onOpen} />
      ))}
    </div>
  </section>
);
