import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = {
  children: ReactNode;
  /**
   * Collée sous la barre du haut au défilement, sur toute la largeur du PageContainer
   * (marges négatives : à mettre directement dans un PageContainer).
   */
  sticky?: boolean;
  /** Nom accessible (`role="toolbar"`). */
  label?: string;
  className?: string;
};

/**
 * Barre de filtres d'une collection (Coolify « Tables » : recherche, filtres, actions).
 * Ordre : filtres (SegmentedFilter, Select) à gauche, ToolbarSpacer, puis SearchInput à droite.
 */
export const Toolbar: FC<Props> = ({ children, sticky, label, className }) => (
  <div
    role="toolbar"
    aria-label={label}
    className={cn(
      "flex flex-wrap items-center gap-2",
      sticky &&
        "sticky top-(--header-height) z-20 -mx-4 border-b border-chrome-border bg-app/85 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6",
      className,
    )}
  >
    {children}
  </div>
);

/** Pousse la suite de la barre à droite (sur petit écran : pleine largeur). */
export const ToolbarSpacer: FC = () => <div className="ml-auto max-sm:hidden" aria-hidden />;
