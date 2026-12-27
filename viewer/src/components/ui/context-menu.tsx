"use client";

/**
 * Menu contextuel. Rendu de Coolify via `@/libs/menu`
 * (panneau opaque `menu`, lignes de 28 px, coche violette à droite pour l'état choisi).
 * Échap est écouté ici. Un item avec `items` ouvre un sous-menu, au survol ou au clavier.
 */

import { Check, ChevronRight, Minus } from "lucide-react";
import type { FC, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  submenuPosition,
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
  /** Ligne à cocher : une case à droite, toujours visible. `mixed` : cochée en partie. */
  checked?: boolean | "mixed";
  disabled?: boolean;
  /** Sous-menu (un seul niveau) : la ligne l'ouvre au lieu d'agir. */
  items?: ContextMenuItem[];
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

/** Temps pour rejoindre le sous-menu en diagonale, en passant sur les lignes voisines. */
const SUBMENU_CLOSE_MS = 300;

/** Sous-menu ouvert : sa ligne, et `focus` s'il a été ouvert au clavier (premier item focalisé). */
type OpenSubmenu = { index: number; row: HTMLElement; focus: boolean };

/** Même case que `Checkbox`, sans champ : la ligne entière est le bouton. */
const CheckMark: FC<{ checked: boolean | "mixed" }> = ({ checked }) => {
  const Mark = checked === "mixed" ? Minus : Check;
  return (
    <span
      className={cn(
        "ml-auto flex size-4 shrink-0 items-center justify-center rounded-[5px] border",
        checked ? "border-brand bg-brand" : "border-white/14 bg-white/4",
      )}
    >
      {checked && <Mark className="size-3 text-white" strokeWidth={3} aria-hidden />}
    </span>
  );
};

/** Contenu d'une ligne : icône, libellé, puis coche ou chevron. */
const RowContent: FC<{ item: ContextMenuItem; toned: boolean }> = ({ item, toned }) => (
  <>
    <span className="flex items-center gap-2 min-w-0">
      {item.icon && <span className={cn("shrink-0", !toned && "text-fg-faint")}>{item.icon}</span>}
      <span className="truncate">{item.label}</span>
    </span>
    {item.selected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-brand-light" />}
    {item.checked !== undefined && <CheckMark checked={item.checked} />}
    {item.items && <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-fg-faint" />}
  </>
);

const rowClass = (item: ContextMenuItem) => {
  const tone = item.tone ?? (item.danger ? "danger" : undefined);
  return cn(MENU_ITEM_CLASS, !item.disabled && tone && TONE_CLASS[tone]);
};
const isToned = (item: ContextMenuItem) => Boolean(item.tone ?? item.danger);

/** Ligne qui agit : au menu comme au sous-menu. */
const ActionRow: FC<{ item: ContextMenuItem; onDone: (viaKeyboard: boolean) => void }> = ({
  item,
  onDone,
}) => (
  <Button
    variant="menu"
    size="auto"
    fullWidth
    role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
    aria-checked={item.checked}
    aria-current={item.selected || undefined}
    disabled={item.disabled}
    {...menuItemActionProps(item, onDone)}
    className={rowClass(item)}
  >
    <RowContent item={item} toned={isToned(item)} />
  </Button>
);

/** Ligne qui ouvre un sous-menu : clic, Entrée, Espace ou flèche droite. */
const SubmenuRow: FC<{
  item: ContextMenuItem;
  open: boolean;
  onOpen: (row: HTMLElement, focus: boolean) => void;
}> = ({ item, open, onOpen }) => (
  <Button
    variant="menu"
    size="auto"
    fullWidth
    role="menuitem"
    aria-haspopup="menu"
    aria-expanded={open}
    disabled={item.disabled}
    // Un clic au clavier (Entrée, Espace) a un `detail` à 0.
    onClick={(event) => onOpen(event.currentTarget.parentElement!, event.detail === 0)}
    onKeyDown={(event) => {
      if (event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      onOpen(event.currentTarget.parentElement!, true);
    }}
    className={cn(rowClass(item), open && "bg-hover")}
  >
    <RowContent item={item} toned={isToned(item)} />
  </Button>
);

/** Panneau du sous-menu, à côté du menu. Flèche gauche : retour à sa ligne. */
const Submenu: FC<{
  parent: ContextMenuItem;
  open: OpenSubmenu;
  panelRef: RefObject<HTMLDivElement | null>;
  onEnter: () => void;
  onBack: () => void;
  onDone: (viaKeyboard: boolean) => void;
}> = ({ parent, open, panelRef, onEnter, onBack, onDone }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const { row, focus } = open;
  useLayoutEffect(() => {
    const el = ref.current;
    const panel = panelRef.current;
    if (!el || !panel) return;
    const { x, y } = submenuPosition(
      row.getBoundingClientRect(),
      panel.getBoundingClientRect(),
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }, [row, panelRef]);
  useLayoutEffect(() => {
    if (focus) focusMenuItem(ref.current, "first");
  }, [focus]);
  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      aria-label={parent.label}
      className={PANEL_CLASS}
      onPointerEnter={onEnter}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft") return handleMenuKeyDown(event, ref.current);
        event.preventDefault();
        onBack();
      }}
    >
      {parent.items?.map((item) => (
        <div key={item.label} role="none">
          {item.separator && <div role="separator" className={MENU_SEPARATOR_CLASS} />}
          <ActionRow item={item} onDone={onDone} />
        </div>
      ))}
    </div>
  );
};

// Dernier clic gauche (capture) : sert à reconnaître le bouton qui vient d'ouvrir le menu.
let lastClick: { target: Element; at: number } | null = null;
// Dernière action au clavier ou à la souris : un clic droit laisse le focus, parfois visible, à
// l'élément d'avant. Son `:focus-visible` seul ferait croire à une ouverture au clavier.
let lastInputIsKey = false;
if (typeof document !== "undefined") {
  document.addEventListener("keydown", () => (lastInputIsKey = true), true);
  document.addEventListener("pointerdown", () => (lastInputIsKey = false), true);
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
  // Menu et sous-menu : un clic dans l'un ou l'autre n'est pas un clic dehors.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [submenu, setSubmenu] = useState<OpenSubmenu | null>(null);
  const closeTimer = useRef(0);
  const keepSubmenu = useCallback(() => window.clearTimeout(closeTimer.current), []);
  useEffect(() => keepSubmenu, [keepSubmenu]);
  // Élément focalisé avant l'ouverture : il reprend le focus à la fermeture au clavier.
  const previousFocusRef = useRef<HTMLElement | null>(null);
  // Bouton ⋯ qui a ouvert le menu : un nouveau clic dessus ferme le menu.
  const openerRef = useRef<Element | null>(null);

  // Rend le focus à l'élément d'origine si le focus est encore dans le menu.
  const closeAndRestoreFocus = () => {
    const previous = previousFocusRef.current;
    const focusInside = Boolean(rootRef.current?.contains(document.activeElement));
    onClose();
    if (focusInside && previous?.isConnected) previous.focus({ preventScroll: true });
  };

  const openSubmenu = (index: number, row: HTMLElement, focus: boolean) => {
    keepSubmenu();
    setSubmenu((now) => (now?.index === index && !focus ? now : { index, row, focus }));
  };
  // Ferme le sous-menu. Son item focalisé disparaît : le focus revient à la ligne qui l'a ouvert.
  const closeSubmenu = () => {
    keepSubmenu();
    if (submenu && !menuRef.current?.contains(document.activeElement))
      focusMenuItem(submenu.row, "first");
    setSubmenu(null);
  };
  const closeSubmenuSoon = () => {
    keepSubmenu();
    closeTimer.current = window.setTimeout(() => closeRef.current(true), SUBMENU_CLOSE_MS);
  };
  const shownSubmenu = submenu && items[submenu.index];

  // Échap ferme d'abord le sous-menu, puis ce menu seul : capture sur window, avant les raccourcis de la page.
  const close = (submenuOnly: boolean) => {
    if (submenu) closeSubmenu();
    else if (!submenuOnly) closeAndRestoreFocus();
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      closeRef.current(false);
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
    const byKeyboard =
      lastInputIsKey && previous !== document.body && previous?.matches(":focus-visible");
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
      if (rootRef.current && target instanceof Node && !rootRef.current.contains(target)) {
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

  const onDone = (viaKeyboard: boolean) => (viaKeyboard ? closeAndRestoreFocus() : onClose());
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    // Sous-menu ouvert à la souris : la flèche droite y entre.
    if (event.key === "ArrowRight" && submenu) {
      event.preventDefault();
      setSubmenu({ ...submenu, focus: true });
    } else handleMenuKeyDown(event, menuRef.current);
  };

  return createPortal(
    <div
      ref={rootRef}
      className="contents"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      <div
        ref={menuRef}
        role="menu"
        data-context-menu=""
        tabIndex={-1}
        aria-label={ariaLabel}
        className={PANEL_CLASS}
        style={{ left: x, top: y }}
        onKeyDown={onKeyDown}
      >
        {items.map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            role="none"
            onPointerEnter={(event) => {
              if (item.items && !item.disabled) openSubmenu(index, event.currentTarget, false);
              else if (submenu) closeSubmenuSoon();
            }}
            onFocus={() => {
              if (submenu && submenu.index !== index) closeSubmenu();
            }}
          >
            {item.separator && <div role="separator" className={MENU_SEPARATOR_CLASS} />}
            {item.items ? (
              <SubmenuRow
                item={item}
                open={submenu?.index === index}
                onOpen={(row, focus) => openSubmenu(index, row, focus)}
              />
            ) : (
              <ActionRow item={item} onDone={onDone} />
            )}
          </div>
        ))}
        {footer}
      </div>
      {submenu && shownSubmenu?.items && !shownSubmenu.disabled && (
        <Submenu
          parent={shownSubmenu}
          open={submenu}
          panelRef={menuRef}
          onEnter={keepSubmenu}
          onBack={closeSubmenu}
          onDone={onDone}
        />
      )}
    </div>,
    document.body,
  );
}
