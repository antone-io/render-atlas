"use client";

// Repris de RenderFlow : src/components/ui/display/modal-footer.tsx (inchangé, sauf l'import de cn).

import { type FC, type ReactNode, useContext } from "react";

import { cn } from "@/libs/cn";

import { ModalVariantContext } from "./utils/modal-variant";

interface ModalFooterProps {
  className?: string;
  children: ReactNode;
}

/**
 * Pied d'une modale, boutons alignés à droite. Ordre : `Button variant="ghost"`
 * Annuler, puis `Button variant="primary"` de validation (`type="submit"`).
 * `Modal variant="form"` : sous le puits, dans le cadre (modèle Coolify), à
 * rendre APRÈS le `ModalBody`. Sinon : trait au-dessus.
 */
export const ModalFooter: FC<ModalFooterProps> = ({ className, children }) => {
  const variant = useContext(ModalVariantContext);
  return (
    <div
      data-slot="modal-footer"
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-2",
        variant === "form" ? "px-4 py-3" : "border-t border-default pt-4",
        className,
      )}
    >
      {children}
    </div>
  );
};
