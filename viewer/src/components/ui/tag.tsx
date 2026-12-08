// Repris de RenderFlow : src/components/ui/display/tag.tsx (inchangé, sauf l'import de cn).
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
  default:
    "bg-white/4 text-default shadow-btn-neutral border border-secondary " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  floating:
    "bg-elevated/90 backdrop-blur-sm text-muted border border-default shadow-btn-neutral",
  yellow:
    "bg-amber-500/15 text-amber-400 shadow-btn-yellow border border-amber-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  green:
    "bg-emerald-500/15 text-emerald-400 shadow-btn-green border border-emerald-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  blue:
    "bg-blue-500/15 text-blue-400 shadow-btn-blue border border-blue-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  red:
    "bg-red-500/15 text-red-400 shadow-btn-red border border-red-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  purple:
    "bg-violet-500/15 text-violet-400 shadow-btn-purple border border-violet-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  orange:
    "bg-orange-500/15 text-orange-400 border border-orange-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  neutral:
    "bg-zinc-500/15 text-zinc-400 border border-zinc-500/30 " +
    "after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none",
  // Fond plein sans bordure, ombre ni reflet : extension de fichier, tuile dans une carte.
  flat: "bg-elevated text-muted",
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
        "relative overflow-hidden shrink-0 inline-flex items-center",
        iconOnly
          ? `justify-center ${size === "lg" ? "rounded-xl p-3" : "rounded-lg p-1.5"} [&>svg]:block [&>svg]:shrink-0`
          : chip
            ? "gap-1.5 rounded-lg px-2.5 py-1.5 text-sm"
            : cn("rounded font-heading", sizeClassMap[size]),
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
