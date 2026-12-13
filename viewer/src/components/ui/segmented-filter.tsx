import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

/** `count` absent : pas de compteur et l'option reste active (ex. choix d'échelle). */
export type SegmentedOption = { value: string; label: ReactNode; count?: number };

type Props = {
  label: string;
  value: string;
  options: SegmentedOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

/**
 * Filtre à choix unique (`view-toggle` de Coolify) : groupe de 32 px, segment choisi en violet.
 * Une option à 0 résultat est désactivée, sauf si elle est choisie.
 */
export const SegmentedFilter: FC<Props> = ({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}) => (
  <div
    role="radiogroup"
    aria-label={label}
    className={cn(
      "inline-flex h-8 items-center gap-0.5 rounded-lg border border-hairline bg-white/6 p-0.5",
      className,
    )}
  >
    {options.map((option) => {
      const active = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={active}
          disabled={disabled || (!active && option.count === 0)}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex h-full items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap outline-none",
            "transition-colors duration-[120ms] ease-out focus-visible:shadow-focus-ring",
            "disabled:cursor-not-allowed disabled:opacity-40",
            active
              ? "bg-linear-to-b from-brand-hover to-brand-press text-brand-foreground"
              : "text-fg-dim hover:bg-white/6 hover:text-fg",
          )}
        >
          {option.label}
          {option.count !== undefined && (
            <span className={cn("tabular-nums", active ? "text-white/70" : "text-fg-faint")}>
              {option.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);
