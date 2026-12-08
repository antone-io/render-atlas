import type { FC, ReactNode } from "react";

type Props = { label: string; hint?: ReactNode; htmlFor?: string; children: ReactNode };

/** Champ du formulaire : libellé, contrôle, aide courte. */
export const Field: FC<Props> = ({ label, hint, htmlFor, children }) => (
  <div className="space-y-1.5">
    <label htmlFor={htmlFor} className="block text-xs font-medium text-neutral-300">
      {label}
    </label>
    {children}
    {hint && <p className="text-[11px] leading-relaxed text-neutral-500">{hint}</p>}
  </div>
);

export const INPUT_CLASS =
  "h-8 w-full rounded-md border border-white/10 bg-white/[0.03] px-2.5 text-sm text-neutral-100 outline-none " +
  "placeholder:text-neutral-600 focus:border-white/25 disabled:cursor-not-allowed disabled:opacity-50";
