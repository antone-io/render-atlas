import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

import type { BadgeTone } from "./types";

export type { BadgeTone };

/** Couleur de texte par ton : sert au Badge, au StatusBadge et au StatusDot. */
export const TONE_TEXT: Record<BadgeTone, string> = {
  success: "text-success",
  info: "text-brand-light",
  warning: "text-warning",
  neutral: "text-neutral-400",
  danger: "text-error",
};

// Pastille de Coolify (badge de mise à jour) : fond 10 %, anneau intérieur 25 % de la même couleur.
const TONES: Record<BadgeTone, string> = {
  success: "bg-success/10 ring-success/25",
  info: "bg-brand-light/10 ring-brand-light/25",
  warning: "bg-warning/10 ring-warning/25",
  neutral: "bg-white/6 ring-white/10",
  danger: "bg-error/10 ring-error/25",
};

type Props = { tone: BadgeTone; children: ReactNode; className?: string };

/** Pastille courte (compteur, libellé). Pour un état (ok, échec), préférer StatusBadge. */
export const Badge: FC<Props> = ({ tone, children, className }) => (
  <span
    className={cn(
      "inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-2xs font-semibold whitespace-nowrap ring-1 ring-inset",
      TONES[tone],
      TONE_TEXT[tone],
      className,
    )}
  >
    {children}
  </span>
);
