"use client";

// Repris de RenderFlow : src/components/ui/display/modal-body.tsx (classes inchangées).
// Retiré : FieldSurfaceContext (variante `settings` des champs), la galerie n'a pas de formulaire.

import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

interface ModalBodyProps {
  /**
   * Contenu long : le puits défile, en-tête et pied restent visibles. La
   * hauteur est bornée par le panneau (`Modal scroll`).
   */
  scroll?: boolean;
  /**
   * Puits bord à bord : sans marge ni espacement, contenu rogné aux coins
   * (image, canevas). Ex. visionneuse de capture.
   */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Puits d'une modale de formulaire (modèle Coolify : carte + puits) : fond
 * `settings-well`, marge 16 px, champs espacés de 16 px. Les `Input`,
 * `Textarea` et `NumberInput` du puits prennent la variante `settings`.
 */
export const ModalBody: FC<ModalBodyProps> = ({ scroll, flush, className, children }) => (
  <div
    data-slot="modal-body"
    data-scroll={scroll ? "" : undefined}
    className={cn(
      "relative min-h-0 rounded-lg border border-white/7 bg-settings-well",
      flush ? "overflow-hidden" : "p-4 space-y-4",
      scroll && "flex-1 overflow-y-auto overscroll-contain",
      className,
    )}
  >
    {children}
  </div>
);
