import type { FC } from "react";
import type { BadgeTone } from "./badge";

const TONES: Record<BadgeTone, string> = {
  success: "bg-emerald-400",
  info: "bg-sky-400",
  warning: "bg-amber-400",
  neutral: "bg-neutral-400",
  danger: "bg-rose-400",
};

type Props = { tone: BadgeTone };

export const StatusDot: FC<Props> = ({ tone }) => (
  <span className={`size-1.5 shrink-0 rounded-full ${TONES[tone]}`} aria-hidden />
);
