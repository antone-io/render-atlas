/** Raccourcis d'annulation. Fonction pure (pas de DOM), testée par Vitest depuis la racine du dépôt. */
import type { UndoAction } from "../../../../../src/report/undo.ts";

type Keys = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

/** Ctrl + Z : annuler. Ctrl + Y ou Ctrl + Maj + Z : refaire. Cmd sur Mac. Lettre du clavier, pas sa place. */
export function undoAction({ key, ctrlKey, metaKey, shiftKey, altKey }: Keys): UndoAction | null {
  if (altKey || !(ctrlKey || metaKey)) return null;
  const letter = key.toLowerCase();
  if (letter === "z") return shiftKey ? "redo" : "undo";
  return letter === "y" && !shiftKey ? "redo" : null;
}
