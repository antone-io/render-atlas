import type { CSSProperties, FC } from "react";

import { cn } from "@/libs/cn";
import styles from "./shimmer.module.css";

type Props = {
  /** Place dans le parent, qui doit être positionné. Ex. `inset-0`. */
  className?: string;
  /** `--shimmer-period` : distance entre deux passages, si 480 px ne va pas. */
  style?: CSSProperties & { "--shimmer-period"?: string };
};

/** Reflet qui balaie une image en attente. Décoratif : l'attente doit aussi être dite en texte. */
export const Shimmer: FC<Props> = ({ className, style }) => (
  <span aria-hidden className={cn(styles.shimmer, className)} style={style} />
);
