"use client";

/**
 * Repris de RenderFlow : src/components/ui/display/button.tsx (+ src/lib/utils/app/button-size.ts,
 * copié dans libs/button-size.ts). Classes inchangées.
 * Variantes gardées : lignes de menu (`menu`, `menu-danger`, `menu-warning`), `subtle`,
 * `secondary` et `ghost` (en-têtes de `Modal`). Retirés : autres variantes, chargement, libellé
 * roulant. `href` rend un simple `<a>` (pas de routage next-intl dans la galerie).
 * Différences : `variant` vaut `menu` et `size` vaut `auto` par défaut (usages de la galerie).
 */
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type AriaAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";

import Tooltip from "@/components/ui/tooltip";
import {
  attachedBorderClass,
  type ButtonAttached,
  type ButtonRadius,
  buttonShapeClass,
  type ButtonSize,
  buttonSizeClass,
} from "@/libs/button-size";
import { cn } from "@/libs/cn";
import { MENU_DANGER_CLASS } from "@/libs/menu";

// Ré-export : les appelants importent le type depuis le bouton.
export type { ButtonAttached, ButtonRadius, ButtonSize };

export type ButtonVariant = "secondary" | "ghost" | "menu" | "menu-danger" | "menu-warning" | "subtle";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  fullWidth?: boolean;
  iconOnly?: boolean;
  href?: string;
  target?: string;
  rel?: string;
  /** Tooltip au survol (enveloppe le bouton dans `Tooltip`). Sert aussi
   * d'aria-label pour un bouton `iconOnly` quand c'est une chaîne. */
  tooltip?: ReactNode;
  /** État actif/enfoncé (toggle, filtre sélectionné) → fond hover + aria-pressed. */
  active?: boolean;
  /** Arrondi : `none`, `sm` 4 px, `md` 6 px, `lg` 8 px, `xl` 12 px, `full`.
   * Sans valeur : `md`, ou `sm` en iconOnly. */
  radius?: ButtonRadius;
  /** Bouton collé dans un groupe (`start` | `middle` | `end`) : coins intérieurs carrés. */
  attached?: ButtonAttached;
}

const variantClassMap: Record<ButtonVariant, string> = {
  secondary:
    "bg-white/4 text-default shadow-btn-neutral border border-secondary " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none after:transition-[background-color] after:duration-150 after:ease-in-out " +
    "hover:bg-white/8 hover:after:from-white/4 " +
    "active:bg-white/12 active:after:from-white/3 " +
    "disabled:opacity-50 disabled:cursor-not-allowed",
  ghost:
    "bg-transparent text-muted hover:text-default disabled:opacity-50 disabled:cursor-not-allowed",
  // Ligne de menu ou de liste : survol translucide, visible sur toutes les surfaces.
  menu:
    "bg-transparent text-default hover:bg-white/5 focus-visible:bg-white/5 justify-start text-left " +
    "disabled:opacity-50 disabled:cursor-not-allowed",
  "menu-danger":
    `bg-transparent ${MENU_DANGER_CLASS} justify-start text-left ` +
    "disabled:opacity-50 disabled:cursor-not-allowed",
  "menu-warning":
    "bg-transparent text-warning hover:bg-warning-10 justify-start text-left " +
    "disabled:opacity-50 disabled:cursor-not-allowed",
  // Action discrète (lien tertiaire, fermer, effacer) : plus effacée que ghost.
  subtle:
    "bg-transparent text-tertiary hover:text-default disabled:opacity-50 disabled:cursor-not-allowed",
};

const iconOnlyVariantClassMap: Partial<Record<ButtonVariant, string>> = {
  ghost:
    "text-muted hover:bg-hover hover:text-default disabled:opacity-50 disabled:cursor-not-allowed",
  subtle:
    "text-tertiary hover:bg-hover hover:text-default disabled:opacity-50 disabled:cursor-not-allowed",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "menu",
      size = "auto",
      icon,
      fullWidth = false,
      iconOnly = false,
      className,
      children,
      disabled,
      type = "button",
      href,
      title,
      tooltip,
      active,
      radius,
      attached,
      ...props
    }: ButtonProps,
    ref: Ref<HTMLButtonElement>,
  ) => {
    const classes = cn(
      "relative overflow-hidden inline-flex items-center justify-center gap-1.5 font-medium transition-[background-color,box-shadow,color,opacity] duration-150 ease-in-out outline-none",
      // Focus clavier unique pour toutes les variantes, en <button> comme en lien <a>.
      "focus-visible:shadow-focus-ring",
      buttonShapeClass(iconOnly, radius, attached),
      iconOnly
        ? (iconOnlyVariantClassMap[variant] ?? variantClassMap[variant])
        : variantClassMap[variant],
      // Après la variante : sa classe `border` effacerait `border-r-0` (double trait à la jonction).
      attachedBorderClass(attached),
      buttonSizeClass(size, iconOnly),
      fullWidth && "w-full",
      active && "bg-hover text-default",
      className,
    );

    // Sans texte visible (iconOnly, ou libellé masqué), le nom accessible vient de title ou de la bulle.
    const hasVisibleText =
      children !== undefined && children !== null && children !== false && children !== "";
    const ariaLabel =
      (props as AriaAttributes)["aria-label"] ??
      (iconOnly || !hasVisibleText
        ? (title ?? (typeof tooltip === "string" ? tooltip : undefined))
        : undefined);

    const withTooltip = (node: ReactNode) =>
      tooltip ? <Tooltip content={tooltip}>{node}</Tooltip> : node;

    if (href) {
      return withTooltip(
        <a
          href={href}
          className={classes}
          title={title}
          {...(props as unknown as AnchorHTMLAttributes<HTMLAnchorElement>)}
        >
          {icon}
          {children}
        </a>,
      );
    }

    return withTooltip(
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={classes}
        title={title}
        aria-label={ariaLabel}
        aria-pressed={active}
        {...props}
      >
        {icon}
        {children}
      </button>,
    );
  },
);

Button.displayName = "Button";
