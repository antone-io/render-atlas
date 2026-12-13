import { Loader2 } from "lucide-react";
import type { FC } from "react";

import { cn } from "@/libs/cn";

type SpinnerProps = { className?: string; label?: string };

/** Indicateur de chargement (`loading-indicator` de Coolify : violet clair). */
export const Spinner: FC<SpinnerProps> = ({ className, label = "Loading" }) => (
  <Loader2
    role="status"
    aria-label={label}
    className={cn("size-4 animate-spin text-brand-light", className)}
  />
);

type SkeletonProps = { className?: string };

/** Bloc de remplacement pendant un chargement. Taille et forme via `className`. */
export const Skeleton: FC<SkeletonProps> = ({ className }) => (
  <div aria-hidden className={cn("animate-pulse rounded-lg bg-white/6", className)} />
);
