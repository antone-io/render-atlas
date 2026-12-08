"use client";

import { useState, type FC } from "react";
import { Keyboard } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";

const SHORTCUTS: [string[], string][] = [
  [["Drag"], "Pan (also Space + drag, wheel)"],
  [["Ctrl", "Wheel"], "Zoom (also pinch)"],
  [["+", "-"], "Zoom in, zoom out"],
  [["Shift", "1"], "Fit all"],
  [["Shift", "0"], "Zoom to 100%"],
  [["Shift", "2"], "Fit selection"],
  [["Double click"], "Fit a capture"],
  [["/"], "Search (Enter: next, Shift+Enter: previous)"],
  [["Esc"], "Clear selection"],
];

/** Raccourcis du canevas, ouverts au survol ou au focus du bouton clavier. */
export const ShortcutsPopover: FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="Keyboard shortcuts"
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex size-7 items-center justify-center rounded-md text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
      >
        <Keyboard className="size-3.5" />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute bottom-full left-0 mb-2 flex flex-col gap-1.5 rounded-lg border border-white/10 bg-neutral-900 p-3 text-xs whitespace-nowrap text-neutral-300 shadow-2xl"
        >
          {SHORTCUTS.map(([keys, label]) => (
            <div key={label} className="flex items-center gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
              <span className="ml-1">{label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
