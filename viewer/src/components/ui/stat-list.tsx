import type { FC } from "react";

import { cn } from "@/libs/cn";

import { TONE_TEXT } from "./badge";
import type { StatItem } from "./types";

export type { StatItem };

type Props = { items: StatItem[]; className?: string };

/** Bande de chiffres clés d'un en-tête de page : libellé 11 px, valeur 16 px, séparateurs fins. */
export const StatList: FC<Props> = ({ items, className }) => (
  <dl
    className={cn(
      "flex divide-x divide-divider rounded-lg border border-hairline bg-panel",
      className,
    )}
  >
    {items.map((item) => (
      <div key={item.label} className="px-4 py-2">
        <dt className="text-2xs text-fg-faint">{item.label}</dt>
        <dd
          className={cn(
            "text-base font-semibold tabular-nums",
            item.dim ? "text-fg-faint" : item.tone ? TONE_TEXT[item.tone] : "text-fg",
          )}
        >
          {item.value}
        </dd>
      </div>
    ))}
  </dl>
);
