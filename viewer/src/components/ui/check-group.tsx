import { Check } from "lucide-react";
import type { FC } from "react";

import { cn } from "@/libs/cn";

type Props = {
  label: string;
  options: string[];
  selected: string[];
  disabled?: boolean;
  onToggle: (value: string) => void;
};

/** Choix multiple en pastilles (langues, écrans) : pastille cochée en teinte violette. */
export const CheckGroup: FC<Props> = ({ label, options, selected, disabled, onToggle }) => (
  <fieldset className="space-y-1.5" disabled={disabled}>
    <legend className="mb-1.5 text-ui font-medium text-fg-dim">{label}</legend>
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const checked = selected.includes(option);
        return (
          <label
            key={option}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-[120ms]",
              "has-focus-visible:shadow-focus-ring has-disabled:cursor-not-allowed has-disabled:opacity-50",
              checked
                ? "border-brand-light/30 bg-brand/15 text-fg"
                : "border-hairline bg-white/4 text-fg-dim hover:text-fg",
            )}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={checked}
              onChange={() => onToggle(option)}
            />
            {checked && <Check className="size-3 text-brand-light" strokeWidth={3} aria-hidden />}
            {option}
          </label>
        );
      })}
    </div>
  </fieldset>
);
