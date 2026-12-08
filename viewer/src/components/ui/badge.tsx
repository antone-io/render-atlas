import type { FC, ReactNode } from "react";

export type BadgeTone = "success" | "info" | "warning" | "neutral" | "danger";

const TONES: Record<BadgeTone, string> = {
  success: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20",
  info: "bg-sky-500/10 text-sky-300 ring-sky-500/20",
  warning: "bg-amber-500/10 text-amber-300 ring-amber-500/20",
  neutral: "bg-neutral-500/10 text-neutral-300 ring-neutral-500/25",
  danger: "bg-rose-500/10 text-rose-300 ring-rose-500/20",
};

type Props = { tone: BadgeTone; children: ReactNode };

export const Badge: FC<Props> = ({ tone, children }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${TONES[tone]}`}
  >
    {children}
  </span>
);
