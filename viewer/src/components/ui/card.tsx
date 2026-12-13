import type { FC, HTMLAttributes, ReactNode } from "react";

import { cn } from "@/libs/cn";

type CardProps = {
  title?: ReactNode;
  /** Ligne courte sous le titre (11 px, texte faible). */
  description?: ReactNode;
  /** À droite de la ligne de titre : boutons, badges, filtre. */
  actions?: ReactNode;
  /** Puits bord à bord (tableau, liste, image) : pas de padding. */
  flush?: boolean;
  /** `false` : pas de puits, les enfants vont directement dans la boîte. */
  well?: boolean;
  className?: string;
  wellClassName?: string;
  children: ReactNode;
};

/**
 * Carte de Coolify (P4 « Card ») : boîte extérieure (`card-frame`, arrondi 12 px, marge 6 px),
 * ligne de titre, puits (`card`, arrondi 8 px, padding 16 px). Jamais `overflow-hidden` sur la
 * boîte : les menus et bulles doivent en sortir. Empiler les cartes avec un `gap-6`.
 */
export const Card: FC<CardProps> = ({
  title,
  description,
  actions,
  flush,
  well = true,
  className,
  wellClassName,
  children,
}) => (
  <section
    className={cn("flex flex-col rounded-xl border border-hairline bg-card-frame p-1.5", className)}
  >
    {(title || actions) && (
      <header className="flex flex-wrap items-center justify-between gap-4 px-2 pt-1 pb-2.5">
        <div className="min-w-0">
          {title && <h2 className="text-ui font-semibold text-fg-dim">{title}</h2>}
          {description && <p className="mt-0.5 text-2xs text-fg-faint">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
    )}
    {well ? (
      <CardWell flush={flush} className={wellClassName}>
        {children}
      </CardWell>
    ) : (
      children
    )}
  </section>
);

type WellProps = HTMLAttributes<HTMLDivElement> & { flush?: boolean };

/** Puits seul (panneau en creux) : à mettre dans une Card, ou seul pour un bloc simple. */
export const CardWell: FC<WellProps> = ({ flush, className, ...props }) => (
  <div
    className={cn(
      "relative rounded-lg border border-well-border bg-card shadow-well",
      !flush && "p-4",
      className,
    )}
    {...props}
  />
);

type TileProps = HTMLAttributes<HTMLDivElement> & {
  /** Tuile cliquable : survol plus clair, curseur main. */
  interactive?: boolean;
  /** Coupe le contenu à l'arrondi (image bord à bord). Aucun menu ni bulle ne doit être rendu dedans. */
  clip?: boolean;
  /** Bord plus clair au survol, et classe `group` : un enfant peut réagir (`group-hover:`). */
  hover?: boolean;
};

/** Tuile de grille (Coolify : carte sans puits, fond `panel`). Ex. vignette de capture. */
export const Tile: FC<TileProps> = ({ interactive, clip, hover, className, ...props }) => (
  <div
    className={cn(
      "relative rounded-lg border border-hairline bg-panel transition-colors duration-150",
      interactive && "cursor-pointer hover:border-white/12 hover:bg-raised",
      hover && "group hover:border-white/12",
      clip && "overflow-hidden",
      className,
    )}
    {...props}
  />
);
