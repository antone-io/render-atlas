"use client";

/**
 * Repris de RenderFlow : src/components/ui/feedback/context-menu.tsx. Rendu de Coolify via `@/libs/menu`
 * (panneau opaque `menu`, lignes de 28 px, coche violette à droite pour l'état choisi).
 * Adaptations : Échap écouté ici (RenderFlow passe par un registre `useEscapeClose`),
 * imports des copies locales (`Button`, `cn`, `menu`).
 */

import { Check } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/libs/cn";
import {
  focusMenuItem,
  handleMenuKeyDown,
  MENU_DANGER_CLASS,
  MENU_ITEM_CLASS,
  MENU_PANEL_CLASS,
  MENU_SEPARATOR_CLASS,
  menuItemActionProps,
  type MenuItemTone,
} from "@/libs/menu";

export interface ContextMenuItem {
  label: string;
  /** Optionnel pour un item lien (`href`). */
  onClick?: () => void;
  icon?: ReactNode;
  danger?: boolean;
  /** Couleur de l'item : `danger` (= `danger: true`), `warning`, `primary`. */
  tone?: MenuItemTone;
  /** Item lien (`<a>`) : navigue au lieu d'appeler `onClick`. */
  href?: string;
  /** Cible du lien (`_blank` ajoute `rel="noopener noreferrer"`). */
  target?: string;
  /** Action au `mousedown` : garde le focus d'un champ (ex. « Renommer »). */
  actOnMouseDown?: boolean;
  separator?: boolean;
  /** Check à droite (état sélectionné) */
  selected?: boolean;
  disabled?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  footer?: ReactNode;
  /** Nom accessible du menu (`role="menu"`). */
  "aria-label"?: string;
  /**
   * Déclencheur du menu (bouton « ⋯ ») : un clic dessus ne ferme pas le menu,
   * son propre `onClick` bascule l'ouverture.
   */
  anchorRef?: RefObject<HTMLElement | null>;
}

// Couleur de la ligne (sur la variante `menu`). `danger` : rendu unique des actions destructives.
const TONE_CLASS: Record<MenuItemTone, string> = {
  danger: MENU_DANGER_CLASS,
  warning: "text-warning hover:text-warning",
  primary: "text-brand-light hover:text-brand-light",
};

// Panneau et ligne : modèle Coolify partagé avec `DropdownButton` (`@/libs/menu`).
const PANEL_CLASS = cn(
  MENU_PANEL_CLASS,
  "fixed z-9999 min-w-40 max-w-80 overflow-hidden animate-fade-in outline-none",
);

// Dernier clic gauche (capture) : sert à reconnaître le bouton qui vient d'ouvrir le menu.
let lastClick: { target: Element; at: number } | null = null;
if (typeof document !== "undefined") {
  document.addEventListener(
    "click",
    (event) => {
      if (event.button === 0 && event.target instanceof Element)
        lastClick = { target: event.target, at: performance.now() };
    },
    true,
  );
}

/** Bouton qui vient d'ouvrir le menu d'un clic (pas un clic droit), sinon `null`. */
function openerButton(): Element | null {
  if (!lastClick || performance.now() - lastClick.at > 300) return null;
  return lastClick.target.closest("button, [role='button'], a");
}

/**
 * Le menu se ferme au `pointerdown` : le `click` qui suit sur le bouton d'ouverture
 * le rouvrirait. Ce clic-là est avalé (capture sur le document, avant React).
 */
function swallowNextClickOn(opener: Element) {
  const stop = (event: MouseEvent) => {
    if (event.target instanceof Node && opener.contains(event.target)) {
      event.stopPropagation();
      event.preventDefault();
    }
    cleanup();
  };
  const cleanup = () => {
    document.removeEventListener("click", stop, true);
    clearTimeout(timer);
  };
  const timer = setTimeout(cleanup, 1000);
  document.addEventListener("click", stop, true);
}

export default function ContextMenu({
  x,
  y,
  items,
  onClose,
  footer,
  "aria-label": ariaLabel,
  anchorRef,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  // Élément focalisé avant l'ouverture : il reprend le focus à la fermeture au clavier.
  const previousFocusRef = useRef<HTMLElement | null>(null);
  // Bouton ⋯ qui a ouvert le menu : un nouveau clic dessus ferme le menu.
  const openerRef = useRef<Element | null>(null);

  // Rend le focus à l'élément d'origine si le focus est encore dans le menu.
  const closeAndRestoreFocus = () => {
    const previous = previousFocusRef.current;
    const focusInside = Boolean(menuRef.current?.contains(document.activeElement));
    onClose();
    if (focusInside && previous?.isConnected) previous.focus({ preventScroll: true });
  };

  // Échap ferme ce menu seul : capture sur window, avant les raccourcis de la page.
  const closeRef = useRef(closeAndRestoreFocus);
  useEffect(() => {
    closeRef.current = closeAndRestoreFocus;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      closeRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // À l'ouverture : au clavier (déclencheur en `:focus-visible`), focus sur le premier item ;
  // à la souris (clic droit), focus sur le menu seul : aucune ligne surlignée, les flèches
  // vont ensuite au premier ou au dernier item.
  useLayoutEffect(() => {
    openerRef.current = openerButton();
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousFocusRef.current = previous;
    const byKeyboard = previous !== document.body && previous?.matches(":focus-visible");
    if (byKeyboard) focusMenuItem(menuRef.current, "first");
    else menuRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      if (event.button !== 0 && event.button !== 2) return;
      const target = event.target;
      if (target instanceof Node && anchorRef?.current?.contains(target)) return;
      const opener = openerRef.current;
      if (event.button === 0 && opener && target instanceof Node && opener.contains(target)) {
        swallowNextClickOn(opener);
        onClose();
        return;
      }
      if (menuRef.current && target instanceof Node && !menuRef.current.contains(target)) {
        onClose();
      }
    };
    const handleBlur = () => onClose();

    // pointerdown (capture) — mousedown/compat click sont avalés par dnd-kit
    // PointerSensor preventDefault sur les lignes useSortable; pointerdown est
    // toujours délivré et la phase capture reçoit l'event avant tout
    // stopPropagation en aval.
    document.addEventListener("pointerdown", handleClickOutside, true);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      window.removeEventListener("blur", handleBlur);
    };
  }, [onClose, anchorRef]);

  // Adjust position to keep menu within viewport
  useEffect(() => {
    if (!menuRef.current) return;
    const menu = menuRef.current;
    const rect = menu.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let adjustedX = x;
    let adjustedY = y;

    // Calcul depuis x / y (pas depuis la position déjà corrigée) : un second passage de
    // l'effet (StrictMode, dev) remettait le menu à x, hors de l'écran sur téléphone.
    if (x + rect.width > viewportWidth) adjustedX = viewportWidth - rect.width - 10;
    if (y + rect.height > viewportHeight) adjustedY = viewportHeight - rect.height - 10;

    menu.style.left = `${Math.max(0, adjustedX)}px`;
    menu.style.top = `${Math.max(0, adjustedY)}px`;
  }, [x, y]);

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      data-context-menu=""
      tabIndex={-1}
      aria-label={ariaLabel}
      className={PANEL_CLASS}
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      onKeyDown={(event) => handleMenuKeyDown(event, menuRef.current)}
    >
      {items.map((item, index) => {
        const tone = item.tone ?? (item.danger ? "danger" : undefined);
        return (
          <div key={`${item.label}-${index}`} role="none">
            {item.separator && <div role="separator" className={MENU_SEPARATOR_CLASS} />}
            <Button
              variant="menu"
              size="auto"
              fullWidth
              role="menuitem"
              aria-current={item.selected || undefined}
              disabled={item.disabled}
              {...menuItemActionProps(item, (viaKeyboard) =>
                viaKeyboard ? closeAndRestoreFocus() : onClose(),
              )}
              className={cn(MENU_ITEM_CLASS, !item.disabled && tone && TONE_CLASS[tone])}
            >
              <span className="flex items-center gap-2 min-w-0">
                {item.icon && (
                  <span className={cn("shrink-0", !tone && "text-fg-faint")}>{item.icon}</span>
                )}
                <span className="truncate">{item.label}</span>
              </span>
              {item.selected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-brand-light" />}
            </Button>
          </div>
        );
      })}
      {footer}
    </div>,
    document.body,
  );
}
