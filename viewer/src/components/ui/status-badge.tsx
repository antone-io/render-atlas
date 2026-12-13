import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

import type { BadgeTone } from "./types";
import { StatusDot } from "./status-dot";

type Props = { tone: BadgeTone; children: ReactNode; pulse?: boolean; className?: string };

/**
 * État nu de Coolify : point coloré + texte 13 px, sans fond ni bord. Seul le point porte la
 * couleur. À utiliser partout (lignes, cartes, en-têtes) au lieu d'une pastille.
 */
export const StatusBadge: FC<Props> = ({ tone, children, pulse, className }) => (
  <span
    className={cn("inline-flex h-6 items-center gap-1.5 text-ui leading-none text-fg", className)}
  >
    <StatusDot tone={tone} pulse={pulse} />
    {children}
  </span>
);
