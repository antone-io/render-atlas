import type { FC } from "react";

type Props = {
  label: string;
  options: string[];
  selected: string[];
  disabled?: boolean;
  onToggle: (value: string) => void;
};

/** Cases à cocher en pastilles (langues, écrans). */
export const CheckGroup: FC<Props> = ({ label, options, selected, disabled, onToggle }) => (
  <fieldset className="space-y-1.5" disabled={disabled}>
    <legend className="mb-1.5 text-xs font-medium text-neutral-300">{label}</legend>
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const checked = selected.includes(option);
        return (
          <label
            key={option}
            className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors has-disabled:cursor-not-allowed has-disabled:opacity-50 ${
              checked
                ? "border-white/20 bg-white/10 text-neutral-100"
                : "border-white/10 bg-white/[0.02] text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <input
              type="checkbox"
              className="size-3 accent-sky-400"
              checked={checked}
              onChange={() => onToggle(option)}
            />
            {option}
          </label>
        );
      })}
    </div>
  </fieldset>
);
