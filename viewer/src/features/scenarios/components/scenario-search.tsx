"use client";

import { useEffect, useRef, type FC } from "react";
import { Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";

type Props = { value: string; onChange: (value: string) => void };

export const ScenarioSearch: FC<Props> = ({ value, onChange }) => {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // "/" ne vole pas la frappe d'un autre champ.
      if (event.key !== "/" || target?.closest("input, textarea, select, [contenteditable]"))
        return;
      event.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <label className="relative flex h-8 w-full items-center sm:w-64">
      <Search
        className="pointer-events-none absolute left-2.5 size-3.5 text-neutral-500"
        aria-hidden
      />
      <input
        ref={ref}
        type="search"
        value={value}
        placeholder="Search scenarios"
        aria-label="Search scenarios"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onChange("");
            event.currentTarget.blur();
          }
        }}
        className="h-full w-full rounded-lg border border-white/10 bg-white/[0.03] pr-9 pl-8 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-white/20 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <span className="pointer-events-none absolute right-2">
        <Kbd>/</Kbd>
      </span>
    </label>
  );
};
