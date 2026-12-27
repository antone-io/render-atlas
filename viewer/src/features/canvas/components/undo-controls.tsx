"use client";

import { useCallback, useEffect, useState, type FC } from "react";
import { Redo2, Undo2 } from "lucide-react";
import type { UndoAction } from "@core/report/undo";
import { useStale } from "@/components/stale/stale-context";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/libs/cn";
import { MENU_PANEL_CLASS } from "@/libs/menu";
import { undoAction } from "../libs/undo";

type Props = {
  /** Avant le changement du rapport : la vue doit rester en place. */
  onMove: () => void;
};

/**
 * Annuler et refaire les captures du rapport (variantes, pages capturées de nouveau) : boutons,
 * Ctrl + Z, Ctrl + Y. Rien sans `render-atlas ui`, qui seul change le rapport.
 */
export const UndoControls: FC<Props> = ({ onMove }) => {
  const { report, canRefresh, progress, moveHistory } = useStale();
  const [message, setMessage] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const { undo = null, redo = null } = report?.history ?? {};
  // Le rapport est en cours d'écriture : le serveur refuserait.
  const blocked = moving || Boolean(progress);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 2500);
    return () => window.clearTimeout(timer);
  }, [message]);

  const move = useCallback(
    (action: UndoAction) => {
      if (progress) return setMessage("Wait for the end of the capture, or stop it");
      if (moving) return;
      if (!(action === "undo" ? undo : redo)) return setMessage(`Nothing to ${action}`);
      onMove();
      setMoving(true);
      void moveHistory(action)
        .then((label) => {
          if (label) setMessage(`${action === "undo" ? "Undone" : "Redone"}: ${label}`);
        })
        .finally(() => setMoving(false));
    },
    [moveHistory, moving, onMove, progress, redo, undo],
  );

  useEffect(() => {
    if (!canRefresh) return;
    const onKey = (event: KeyboardEvent) => {
      const action = undoAction(event);
      // Champ de texte : Ctrl + Z y annule la frappe.
      const field = "input:not([type=checkbox]), textarea, select";
      if (!action || (event.target as HTMLElement | null)?.closest?.(field)) return;
      event.preventDefault();
      if (!event.repeat) move(action);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [canRefresh, move]);

  if (!canRefresh) return null;
  return (
    <>
      <IconButton
        size="sm"
        icon={<Undo2 />}
        label={undo ? `Undo: ${undo} (Ctrl+Z)` : "Nothing to undo"}
        disabled={!undo || blocked}
        onClick={() => move("undo")}
      />
      <IconButton
        size="sm"
        icon={<Redo2 />}
        label={redo ? `Redo: ${redo} (Ctrl+Y)` : "Nothing to redo"}
        disabled={!redo || blocked}
        onClick={() => move("redo")}
      />
      {message && (
        <div
          role="status"
          className={cn(
            MENU_PANEL_CLASS,
            "absolute bottom-full left-0 mb-2 px-3 py-1.5 text-ui whitespace-nowrap text-fg",
          )}
        >
          {message}
        </div>
      )}
    </>
  );
};
