"use client";

import { useEffect, useRef, type FC } from "react";
import { Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";

type Props = {
  value: string;
  onChange: (value: string) => void;
  hitsText: string;
  onStep: (dir: number) => void;
};

/** Recherche dans les captures : Entrée pour la suivante, Maj+Entrée pour la précédente. */
export const CanvasSearch: FC<Props> = ({ value, onChange, hitsText, onStep }) => {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // "/" ne vole pas la frappe d'un autre champ.
      if (event.key !== "/" || target?.closest("input, textarea, [contenteditable]")) return;
      event.preventDefault();
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex items-center gap-2">
      <label className="relative flex h-8 w-56 items-center">
        <Search
          className="pointer-events-none absolute left-2.5 size-3.5 text-neutral-500"
          aria-hidden
        />
        <input
          ref={ref}
          type="search"
          value={value}
          placeholder="Search captures"
          aria-label="Search captures"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onStep(event.shiftKey ? -1 : 1);
            }
            if (event.key === "Escape") event.currentTarget.blur();
          }}
          className="h-full w-full rounded-lg border border-white/10 bg-white/[0.03] pr-9 pl-8 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-white/20 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <span className="pointer-events-none absolute right-2">
          <Kbd>/</Kbd>
        </span>
      </label>
      <span
        className="min-w-14 text-[11px] whitespace-nowrap text-neutral-500 tabular-nums"
        aria-live="polite"
      >
        {hitsText}
      </span>
    </div>
  );
};
