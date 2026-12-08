import type { FC } from "react";

import { SCALES, type Scale } from "../libs/form";

type Props = { value: Scale; disabled?: boolean; onChange: (value: Scale) => void };

/** Densité des captures (`--scale`) : même rendu que SegmentedFilter, sans compteur. */
export const ScalePicker: FC<Props> = ({ value, disabled, onChange }) => (
  <div
    role="radiogroup"
    aria-label="Scale"
    className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-0.5"
  >
    {SCALES.map((scale) => {
      const active = scale === value;
      return (
        <button
          key={scale}
          type="button"
          role="radio"
          aria-checked={active}
          disabled={disabled}
          onClick={() => onChange(scale)}
          className={`inline-flex h-7 items-center rounded-md px-3 text-xs font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            active
              ? "bg-white/10 text-neutral-100 shadow-sm"
              : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          {scale}x
        </button>
      );
    })}
  </div>
);
