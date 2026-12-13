"use client";

/**
 * Bouton unique de la galerie. Repris de RenderFlow (src/components/ui/display/button.tsx), restylé
 * façon Coolify (DESIGN.md P4 « Buttons ») : 32 px, texte 13 px, arrondi 6 px, tranche de 2 px
 * sous les boutons pleins, qui montent de 1 px au survol et s'enfoncent au clic.
 * Variantes pleines : `primary` (violet, une seule par zone), `secondary` (neutre), `danger`.
 * Variantes plates : `ghost`, `subtle`, lignes de menu (`menu`, `menu-danger`, `menu-warning`).
 * `href` rend un simple `<a>` (pas de routage : la galerie s'ouvre en file://).
 * `variant` vaut `menu` et `size` vaut `auto` par défaut (usages historiques de la galerie).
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

export type ButtonVariant =
  "primary" | "secondary" | "danger" | "ghost" | "menu" | "menu-danger" | "menu-warning" | "subtle";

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

const DISABLED = "disabled:cursor-not-allowed disabled:opacity-50";

// Relief des boutons pleins : tranche de 2 px, +1 px au survol, enfoncé au clic, rien si désactivé.
const RAISED =
  "shadow-depth not-disabled:hover:-translate-y-px not-disabled:hover:shadow-depth-hover " +
  "not-disabled:active:translate-y-0.5 not-disabled:active:shadow-none disabled:shadow-none";

const variantClassMap: Record<ButtonVariant, string> = {
  primary:
    "border border-brand-press bg-linear-to-b from-brand-hover to-brand-press text-brand-foreground " +
    "shadow-depth-brand not-disabled:hover:-translate-y-px not-disabled:hover:shadow-depth-brand-hover " +
    `not-disabled:active:translate-y-0.5 not-disabled:active:shadow-none disabled:shadow-none ${DISABLED}`,
  secondary: `border border-hairline bg-white/6 text-fg hover:bg-white/10 ${RAISED} ${DISABLED}`,
  danger: `border border-hairline bg-white/6 text-error hover:bg-error/10 ${RAISED} ${DISABLED}`,
  ghost: `bg-transparent text-fg-dim hover:bg-white/6 hover:text-fg ${DISABLED}`,
  // Ligne de menu ou de liste : fond `hover` au survol et au focus clavier.
  menu: `bg-transparent text-fg hover:bg-hover focus-visible:bg-hover justify-start text-left ${DISABLED}`,
  "menu-danger": `bg-transparent ${MENU_DANGER_CLASS} justify-start text-left ${DISABLED}`,
  "menu-warning": `bg-transparent text-warning hover:bg-warning/10 justify-start text-left ${DISABLED}`,
  // Action discrète (lien tertiaire, fermer, effacer) : plus effacée que ghost.
  subtle: `bg-transparent text-fg-faint hover:text-fg ${DISABLED}`,
};

// Icône seule (`icon-button` de Coolify) : fond translucide au survol.
const iconOnlyVariantClassMap: Partial<Record<ButtonVariant, string>> = {
  ghost: `text-fg-faint hover:bg-white/7 hover:text-fg ${DISABLED}`,
  subtle: `text-fg-faint hover:bg-white/7 hover:text-fg ${DISABLED}`,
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
      "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium outline-none select-none",
      "transition-[background-color,border-color,box-shadow,color,opacity,transform] duration-[120ms] ease-out",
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
      active && "bg-white/10 text-fg",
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
