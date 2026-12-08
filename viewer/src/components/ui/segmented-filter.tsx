import type { FC, ReactNode } from "react";

export type SegmentedOption = { value: string; label: ReactNode; count: number };

type Props = {
  label: string;
  value: string;
  options: SegmentedOption[];
  onChange: (value: string) => void;
};

export const SegmentedFilter: FC<Props> = ({ label, value, options, onChange }) => (
  <div
    role="radiogroup"
    aria-label={label}
    className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-0.5"
  >
    {options.map((option) => {
      const active = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={active}
          disabled={!active && option.count === 0}
          onClick={() => onChange(option.value)}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
            active
              ? "bg-white/10 text-neutral-100 shadow-sm"
              : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          {option.label}
          <span className={`tabular-nums ${active ? "text-neutral-400" : "text-neutral-500"}`}>
            {option.count}
          </span>
        </button>
      );
    })}
  </div>
);
