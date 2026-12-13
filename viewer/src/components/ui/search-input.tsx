"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, type FC, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/libs/cn";

import { INPUT_CLASS } from "./input";
import { Kbd } from "./kbd";

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Texte d'exemple, sert aussi de nom accessible sans `label`. */
  placeholder: string;
  label?: string;
  /** Touche « / » : met le focus dans le champ (sauf si on tape déjà dans un autre champ). */
  shortcut?: boolean;
  /** Échap vide le champ puis le quitte. `false` : Échap quitte seulement. */
  clearOnEscape?: boolean;
  /** Touches en plus (ex. Entrée pour aller au résultat suivant). */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  /** Texte à droite du champ (ex. « 3 / 12 » résultats), lu par les lecteurs d'écran. */
  trailing?: ReactNode;
  /** Garde la place de `trailing` même vide : la barre ne bouge pas quand le compteur apparaît. */
  reserveTrailing?: boolean;
  /** Largeur : `w-full sm:w-64` par défaut. */
  className?: string;
};

// Un champ où l'on tape déjà : « / » ne lui vole pas la frappe.
const TYPING = "input, textarea, select, [contenteditable]";

/** Champ de recherche d'une barre d'outils : loupe, raccourci « / », Échap pour vider. */
export const SearchInput: FC<Props> = ({
  value,
  onChange,
  placeholder,
  label,
  shortcut = true,
  clearOnEscape = true,
  onKeyDown,
  trailing,
  reserveTrailing,
  className,
}) => {
  const withTrailing = Boolean(trailing) || reserveTrailing;
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== "/" || target?.closest(TYPING)) return;
      event.preventDefault();
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  const field = (
    <label
      className={cn("relative flex h-8 w-full items-center sm:w-64", !withTrailing && className)}
    >
      <Search
        className="pointer-events-none absolute left-2.5 size-3.5 text-fg-faint"
        aria-hidden
      />
      <input
        ref={ref}
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key !== "Escape") return;
          if (clearOnEscape) onChange("");
          event.currentTarget.blur();
        }}
        className={cn(INPUT_CLASS, "pr-9 pl-8 [&::-webkit-search-cancel-button]:hidden")}
      />
      {shortcut && (
        <span className="pointer-events-none absolute right-2">
          <Kbd>/</Kbd>
        </span>
      )}
    </label>
  );
  if (!withTrailing) return field;
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {field}
      <span
        className="min-w-14 text-2xs whitespace-nowrap text-fg-faint tabular-nums"
        aria-live="polite"
      >
        {trailing}
      </span>
    </div>
  );
};
