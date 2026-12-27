"use client";

import { useState, type FC } from "react";
import { Keyboard } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/libs/cn";
import { MENU_PANEL_CLASS } from "@/libs/menu";

const SHORTCUTS: [string[], string][] = [
  [["Drag"], "Pan (also Space + drag, wheel)"],
  [["Ctrl", "Wheel"], "Zoom (also pinch)"],
  [["+", "-"], "Zoom in, zoom out"],
  [["Shift", "1"], "Fit all"],
  [["Shift", "0"], "Zoom to 100%"],
  [["Shift", "2"], "Fit selection"],
  [["Double click"], "Fit a capture"],
  [["Shift", "Click"], "Add or remove a capture (also Ctrl + click)"],
  [["Shift", "Drag"], "Select with a frame"],
  [["Right click"], "Menu of a capture or a section"],
  [["Ctrl", "Z"], "Undo the last capture or variants"],
  [["Ctrl", "Y"], "Redo (also Ctrl + Shift + Z)"],
  [["/"], "Search (Enter: next, Shift+Enter: previous)"],
  [["Esc"], "Clear selection"],
];

/**
 * Raccourcis du canevas, ouverts au survol, au focus ou au clic du bouton clavier.
 * Pas de `Tooltip` partagé : il ignore le toucher, et le clic doit ouvrir la liste sur tablette.
 */
export const ShortcutsPopover: FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <IconButton
        size="sm"
        icon={<Keyboard />}
        label="Keyboard shortcuts"
        showTooltip={false}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div
          role="tooltip"
          className={cn(
            MENU_PANEL_CLASS,
            "absolute bottom-full left-0 mb-2 gap-1.5 p-3 text-xs whitespace-nowrap text-fg-dim",
          )}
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
