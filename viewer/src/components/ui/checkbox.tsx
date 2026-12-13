import { Check } from "lucide-react";
import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  /** Aide sous le libellé (11 px, texte faible). */
  hint?: ReactNode;
  disabled?: boolean;
  /** Nom accessible sans libellé visible. */
  "aria-label"?: string;
  className?: string;
};

/**
 * Case à cocher de Coolify : carré de 16 px, bord fin, fond violet et coche blanche une fois cochée.
 * Le libellé et l'aide sont cliquables.
 */
export const Checkbox: FC<Props> = ({
  checked,
  onChange,
  label,
  hint,
  disabled,
  "aria-label": ariaLabel,
  className,
}) => (
  <label
    className={cn(
      "group flex items-start gap-2.5",
      disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      className,
    )}
  >
    <span className="relative mt-0.5 flex size-4 shrink-0">
      <input
        type="checkbox"
        className="peer absolute inset-0 cursor-[inherit] opacity-0"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="pointer-events-none absolute inset-0 rounded-[5px] border border-white/14 bg-white/4 transition-colors duration-150 ease-out group-hover:border-white/22 peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:shadow-focus-ring" />
      <Check
        className="pointer-events-none absolute inset-0 m-auto size-3 scale-75 text-white opacity-0 transition-[opacity,transform] peer-checked:scale-100 peer-checked:opacity-100"
        strokeWidth={3}
        aria-hidden
      />
    </span>
    {(label || hint) && (
      <span className="min-w-0 space-y-0.5">
        {label && <span className="block text-ui font-medium text-fg-dim">{label}</span>}
        {hint && <span className="block text-2xs leading-relaxed text-fg-faint">{hint}</span>}
      </span>
    )}
  </label>
);
