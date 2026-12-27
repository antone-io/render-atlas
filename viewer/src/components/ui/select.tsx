"use client";

import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";
import { Check, ChevronsUpDown } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/libs/cn";
import { MENU_PANEL_CLASS } from "@/libs/menu";

import { INPUT_CLASS } from "./input";

export type SelectOption<T extends string> = { value: T; label: ReactNode };

type Props<T extends string> = {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Nom accessible du déclencheur. */
  label: string;
  disabled?: boolean;
  /** Largeur du déclencheur (ex. `w-52`). Le menu est au moins aussi large. */
  className?: string;
};

/**
 * Liste déroulante (Coolify : listbox, pas de `<select>` natif). Déclencheur au rendu d'un champ,
 * menu opaque ancré dessous, coche à droite pour l'option choisie. Échap et flèches : Headless UI.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  className,
}: Props<T>) {
  const current = options.find((option) => option.value === value);
  return (
    <Listbox value={value} onChange={onChange} disabled={disabled}>
      <ListboxButton
        aria-label={label}
        className={cn(
          INPUT_CLASS,
          "relative flex items-center pr-8 text-left text-ui data-open:border-brand",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">{current?.label ?? value}</span>
        <ChevronsUpDown
          className="pointer-events-none absolute right-2.5 size-3.5 text-fg-faint"
          aria-hidden
        />
      </ListboxButton>
      <ListboxOptions
        anchor={{ to: "bottom start", gap: 4, padding: 16 }}
        className={cn(
          MENU_PANEL_CLASS,
          "z-9999 max-h-64 max-w-[calc(100vw-2rem)] min-w-(--button-width) overflow-y-auto outline-none",
        )}
      >
        {options.map((option) => (
          <ListboxOption
            key={option.value}
            value={option.value}
            className="group flex min-h-8 cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-ui whitespace-nowrap text-fg select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-focus:bg-hover"
          >
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            <Check className="invisible size-3.5 shrink-0 text-brand-light group-data-selected:visible" />
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
}
