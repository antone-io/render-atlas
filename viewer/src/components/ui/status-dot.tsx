import type { FC } from "react";

import { cn } from "@/libs/cn";

import type { BadgeTone } from "./types";

const TONES: Record<BadgeTone, string> = {
  success: "bg-success",
  info: "bg-brand-light",
  warning: "bg-warning",
  neutral: "bg-neutral-500",
  danger: "bg-error",
};

/** `pulse` : état en cours (capture, chargement). */
type Props = { tone: BadgeTone; pulse?: boolean };

/** Point d'état de 6 px (Coolify « Status badge »). */
export const StatusDot: FC<Props> = ({ tone, pulse }) => (
  <span
    className={cn("size-1.5 shrink-0 rounded-full", TONES[tone], pulse && "animate-pulse")}
    aria-hidden
  />
);
