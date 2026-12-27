/**
 * Base du `ContextMenu` : classes du panneau et des lignes, clavier, action d'une ligne.
 */
import type { KeyboardEvent, MouseEvent } from "react";

/** Couleur d'un item de menu (`DropdownButton`, `ContextMenu`). */
export type MenuItemTone = "danger" | "warning" | "primary";

/** Rendu unique d'une action destructive : texte rouge clair, fond rouge au survol. */
export const MENU_DANGER_CLASS = "text-error hover:bg-error/15 hover:text-error";

// Modèle Coolify (DESIGN.md P4, « Menus, listboxes, and popovers ») : panneau opaque.

/** Surface flottante opaque (menu, popover, panneau du canevas) : arrondi 10 px, bord `menu-border`, ombre `dropdown`. */
export const FLOATING_PANEL_CLASS =
  "bg-menu rounded-menu border border-menu-border shadow-dropdown";

/** Panneau de menu : la surface flottante, marge 4 px, 1 px entre les lignes. */
export const MENU_PANEL_CLASS = `${FLOATING_PANEL_CLASS} p-1 flex flex-col gap-px`;

/** Gabarit d'une ligne `Button variant="menu" size="auto"` : 28 px au moins, arrondi 6 px, texte 13 px. */
export const MENU_ITEM_CLASS = "min-h-7 rounded-md px-2 py-1 gap-2 text-ui font-normal";

/** Séparateur : trait `divider`, 4 px au-dessus et au-dessous, dans la marge du panneau. */
export const MENU_SEPARATOR_CLASS = "my-1 h-px shrink-0 bg-divider";

/** Items atteignables au clavier : rôle de menu et non désactivés. */
const ITEM_SELECTOR = ['[role="menuitem"]', '[role="menuitemcheckbox"]', '[role="menuitemradio"]']
  .map((role) => `${role}:not([disabled]):not([aria-disabled="true"])`)
  .join(", ");

function menuItems(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
}

/** Donne le focus au premier ou au dernier item du menu. */
export function focusMenuItem(container: HTMLElement | null, position: "first" | "last"): void {
  const items = menuItems(container);
  const item = position === "first" ? items[0] : items[items.length - 1];
  item?.focus({ preventScroll: true });
}

/**
 * Navigation clavier d'un menu : flèches haut et bas (en boucle), Début et Fin.
 * Entrée et Espace restent le clic natif des boutons et des liens.
 */
export function handleMenuKeyDown(
  event: KeyboardEvent<HTMLElement>,
  container: HTMLElement | null,
): void {
  const items = menuItems(container);
  if (items.length === 0) return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  const onItem = current !== -1;
  let next: number;
  switch (event.key) {
    case "ArrowDown":
      next = onItem ? (current + 1) % items.length : 0;
      break;
    case "ArrowUp":
      next = onItem ? (current - 1 + items.length) % items.length : items.length - 1;
      break;
    case "Home":
      if (!onItem) return;
      next = 0;
      break;
    case "End":
      if (!onItem) return;
      next = items.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  items[next]?.focus({ preventScroll: true });
}

type Box = { left: number; right: number; top: number };
type Size = { width: number; height: number };

/** Marge et bord du panneau : la première ligne du sous-menu est en face de la sienne. */
const PANEL_EDGE = 5;
/** Le sous-menu couvre un peu le panneau : la souris passe de l'un à l'autre sans trou. */
const SUBMENU_OVERLAP = 4;
const WINDOW_GAP = 10;

/**
 * Place d'un sous-menu : à droite du panneau, à gauche s'il n'y a pas la place, et toujours dans la
 * fenêtre.
 */
export function submenuPosition(row: { top: number }, panel: Box, size: Size, view: Size) {
  const right = panel.right - SUBMENU_OVERLAP;
  const left = panel.left - size.width + SUBMENU_OVERLAP;
  const fitsRight = right + size.width <= view.width;
  const x = fitsRight || left >= 0 ? (fitsRight ? right : left) : view.width - size.width;
  const y = Math.min(row.top - PANEL_EDGE, view.height - size.height - WINDOW_GAP);
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

/** Champs d'un item de menu utiles à son action. */
interface MenuActionItem {
  onClick?: () => void;
  href?: string;
  target?: string;
  disabled?: boolean;
  actOnMouseDown?: boolean;
  keepOpen?: boolean;
}

/**
 * Props d'action d'un item de menu (bouton ou lien) : clic, lien, action au
 * `mousedown`. `onDone` ferme le menu ; `viaKeyboard` vrai pour Entrée ou Espace.
 */
export function menuItemActionProps(item: MenuActionItem, onDone: (viaKeyboard: boolean) => void) {
  return {
    href: item.disabled ? undefined : item.href,
    target: item.href ? item.target : undefined,
    rel: item.href && item.target === "_blank" ? "noopener noreferrer" : undefined,
    onMouseDown: item.actOnMouseDown
      ? (event: MouseEvent<HTMLElement>) => {
          // Garde le focus en place (ex. champ « Renommer ») : l'action part au mousedown.
          event.preventDefault();
          item.onClick?.();
        }
      : undefined,
    onClick: (event: MouseEvent<HTMLElement>) => {
      // Un clic au clavier (Entrée, Espace) a un `detail` à 0.
      const viaKeyboard = event.detail === 0;
      const actedOnMouseDown = Boolean(item.actOnMouseDown) && !viaKeyboard;
      if (!item.href && !actedOnMouseDown) item.onClick?.();
      if (!item.keepOpen) onDone(viaKeyboard);
    },
  };
}
