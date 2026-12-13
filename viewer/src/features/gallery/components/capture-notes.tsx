import type { FC } from "react";
import { captureNotes, type Item } from "../libs/items";

type Props = { item: Item };

export const CaptureNotes: FC<Props> = ({ item }) => {
  const notes = captureNotes(item);
  if (!notes.length) return null;
  return (
    <ul className="space-y-1 text-2xs">
      {notes.map((note, i) => (
        <li
          key={i}
          className={`break-words ${note === item.error ? "text-error" : "text-warning"}`}
        >
          {note}
        </li>
      ))}
    </ul>
  );
};
