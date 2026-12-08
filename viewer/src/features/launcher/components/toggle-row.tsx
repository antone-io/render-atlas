import type { FC, ReactNode } from "react";

type Props = {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/** Case à cocher d'une option (`--states`, `--scenarios`) avec son aide. */
export const ToggleRow: FC<Props> = ({ label, hint, checked, disabled, onChange }) => (
  <label
    className={`flex items-start gap-2.5 ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
  >
    <input
      type="checkbox"
      className="mt-0.5 size-3.5 accent-sky-400"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className="space-y-0.5">
      <span className="block text-xs font-medium text-neutral-200">{label}</span>
      {hint && <span className="block text-[11px] leading-relaxed text-neutral-500">{hint}</span>}
    </span>
  </label>
);
