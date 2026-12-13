// Repris de RenderFlow : src/components/ui/display/tag.tsx, restylé façon Coolify (`tag`, tuile
// d'icône) : fond plein ou teinte 10 %, bord fin, plus de reflet ni d'ombre brillante.
import type { HTMLAttributes, ReactNode, Ref } from "react";

import { cn } from "@/libs/cn";

export type TagVariant =
  | "default"
  | "floating"
  | "yellow"
  | "green"
  | "blue"
  | "red"
  | "purple"
  | "orange"
  | "neutral"
  | "flat";

/** Taille du badge texte : `xs` 9px (défaut), `sm` 10px, `md` 12px, `lg` 14px. Sous lg, xs et sm passent à 11px (lisibilité mobile).
 * En `iconOnly`, seul `lg` change la tuile : grande tuile d'état vide (`p-3 rounded-xl`). */
export type TagSize = "xs" | "sm" | "md" | "lg";

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: TagVariant;
  icon?: ReactNode;
  /** Rendu en tile d'icône seule (padding carré, pas de texte). */
  iconOnly?: boolean;
  /** Rendu en chip : icône + label + actions (taille normale, rounded-lg). */
  chip?: boolean;
  /** Taille du badge texte (ignorée en `chip`, et en `iconOnly` sauf `lg`). */
  size?: TagSize;
  /** Forme pastille (rounded-full). */
  pill?: boolean;
  /** Ref du `span` (déclencheur d'un menu : `TeamBadge`). */
  ref?: Ref<HTMLSpanElement>;
}

const sizeClassMap: Record<TagSize, string> = {
  xs: "gap-1 px-1 py-0.5 text-[9px] max-lg:text-[11px]",
  sm: "gap-1 px-1.5 py-0.5 text-[10px] max-lg:text-[11px]",
  md: "gap-1.5 px-2 py-0.5 text-xs",
  lg: "gap-1.5 px-2.5 py-1 text-sm",
};

const variantClassMap: Record<TagVariant, string> = {
  default: "bg-white/6 text-fg-dim border border-hairline",
  floating: "bg-menu/90 backdrop-blur-sm text-fg-dim border border-menu-border shadow-dropdown",
  // Couleur : teinte 10 %, bord 25 % de la même couleur (classes écrites en entier pour Tailwind).
  yellow: "bg-warning/10 text-warning border border-warning/25",
  green: "bg-success/10 text-success border border-success/25",
  blue: "bg-sky-400/10 text-sky-300 border border-sky-400/25",
  red: "bg-error/10 text-error border border-error/25",
  purple: "bg-brand-light/10 text-brand-light border border-brand-light/25",
  orange: "bg-orange-400/10 text-orange-300 border border-orange-400/25",
  neutral: "bg-white/4 text-neutral-400 border border-white/10",
  // Fond plein sans bordure : extension de fichier, tuile dans une carte.
  flat: "bg-coolgray-100 text-fg-dim",
};

export function Tag({
  variant = "default",
  className,
  icon,
  iconOnly,
  chip,
  size = "xs",
  pill,
  children,
  ...props
}: TagProps) {
  return (
    <span
      className={cn(
        "relative shrink-0 inline-flex items-center font-medium",
        iconOnly
          ? `justify-center ${size === "lg" ? "rounded-xl p-3" : "rounded-lg p-1.5"} [&>svg]:block [&>svg]:shrink-0`
          : chip
            ? "gap-1.5 rounded-lg px-2.5 py-1.5 text-sm"
            : cn("rounded", sizeClassMap[size]),
        pill && "rounded-full",
        variantClassMap[variant],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </span>
  );
}
