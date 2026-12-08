import type { FC } from "react";
import type { Item } from "../libs/items";

type Props = { item: Item };

export const CaptureNotes: FC<Props> = ({ item }) => {
  const notes = [...(item.warnings ?? []), ...(item.error ? [item.error] : [])];
  if (!notes.length) return null;
  return (
    <ul className="space-y-1 text-xs">
      {notes.map((note, i) => (
        <li key={i} className={`break-words ${note === item.error ? "text-rose-300/90" : "text-amber-200/80"}`}>
          {note}
        </li>
      ))}
    </ul>
  );
};
