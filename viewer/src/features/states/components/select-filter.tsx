import type { FC } from "react";
import { ChevronDown } from "lucide-react";

type Props = {
  label: string;
  allLabel: string;
  value: string;
  values: string[];
  onChange: (value: string) => void;
};

export const SelectFilter: FC<Props> = ({ label, allLabel, value, values, onChange }) => (
  <label className="relative flex h-8 items-center">
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-full w-52 appearance-none truncate rounded-lg border border-white/10 bg-white/[0.03] pr-8 pl-2.5 text-xs text-neutral-200 transition-colors hover:border-white/20 focus:border-white/25 focus:outline-none"
    >
      <option value="all">{allLabel}</option>
      {values.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-neutral-500" aria-hidden />
  </label>
);
