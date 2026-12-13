"use client";

// Repris de RenderFlow : src/components/ui/display/modal-header.tsx, couleurs de Coolify (titre 13 px `fg-dim`).
// Adaptations : libellé « Close » en dur (pas de next-intl), imports des copies locales.

import { DialogTitle } from "@headlessui/react";
import { X } from "lucide-react";
import type { FC, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";

interface ModalHeaderProps {
  title: ReactNode;
  icon?: ReactNode;
  iconClassName?: string;
  showCloseButton: boolean;
  onClose: () => void;
  /** `form` : petite ligne de titre posée sur le cadre, sans icône (modèle Coolify). */
  variant: "default" | "form";
  /**
   * `form` : actions à gauche du bouton fermer, séparées par un trait
   * vertical. Plusieurs groupes : les envelopper dans un `flex gap-2`.
   */
  actions?: ReactNode;
}

/** En-tête de `Modal` : titre accessible, icône, bouton de fermeture. */
export const ModalHeader: FC<ModalHeaderProps> = ({
  title,
  icon,
  iconClassName,
  showCloseButton,
  onClose,
  variant,
  actions,
}) => {
  // Modèle Coolify : petit titre seul (pas d'icône), fermer à droite.
  if (variant === "form") {
    return (
      <div className="flex shrink-0 items-center justify-between gap-4 px-2 pt-1 pb-2.5">
        <DialogTitle className="min-w-0 flex-1 truncate py-0.5 text-ui font-semibold text-fg-dim">
          {title}
        </DialogTitle>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {actions && showCloseButton && (
            <span
              className="h-4 w-px bg-divider"
              aria-hidden="true"
              data-slot="modal-header-divider"
            />
          )}
          {showCloseButton && (
            <Button
              iconOnly
              variant="subtle"
              size="sm"
              radius="md"
              icon={<X className="w-4 h-4" />}
              tooltip="Close"
              onClick={onClose}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between border-b border-divider p-4">
      <DialogTitle className="flex items-center gap-2 text-sm font-semibold text-fg">
        {icon && (
          <Tag iconOnly className={iconClassName}>
            {icon}
          </Tag>
        )}
        {title}
      </DialogTitle>
      {showCloseButton && (
        <Button
          iconOnly
          variant="secondary"
          icon={<X className="w-4 h-4" />}
          tooltip="Close"
          onClick={onClose}
          radius="lg"
        />
      )}
    </div>
  );
};
