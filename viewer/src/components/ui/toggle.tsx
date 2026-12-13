import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
};

/** Interrupteur (`role="switch"`) : piste violette quand il est actif. Libellé et aide à droite. */
export const Toggle: FC<Props> = ({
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
      "flex items-start gap-2.5",
      disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      className,
    )}
  >
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative mt-0.5 inline-flex h-4 w-7 shrink-0 items-center rounded-full border outline-none",
        "transition-colors duration-150 ease-out focus-visible:shadow-focus-ring disabled:cursor-not-allowed",
        checked ? "border-brand bg-brand" : "border-white/14 bg-white/8",
      )}
    >
      <span
        className={cn(
          "size-3 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out",
          checked ? "translate-x-3" : "translate-x-0.5",
        )}
      />
    </button>
    {(label || hint) && (
      <span className="min-w-0 space-y-0.5">
        {label && <span className="block text-ui font-medium text-fg-dim">{label}</span>}
        {hint && <span className="block text-2xs leading-relaxed text-fg-faint">{hint}</span>}
      </span>
    )}
  </label>
);
