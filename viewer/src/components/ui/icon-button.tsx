"use client";

import { forwardRef, type ReactNode } from "react";

import { Button, type ButtonProps } from "./button";

export type IconButtonProps = Omit<ButtonProps, "iconOnly" | "icon" | "children" | "tooltip"> & {
  icon: ReactNode;
  /** Nom accessible, affiché aussi en bulle d'aide au survol. */
  label: string;
  /** `false` : pas de bulle (le nom reste en `aria-label`). */
  showTooltip?: boolean;
};

/**
 * Bouton icône seule (`icon-button` de Coolify) : 32 px, icône 16 px, fond translucide au survol.
 * Raccourci de `Button iconOnly` avec un nom obligatoire.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon, label, showTooltip = true, variant = "ghost", size = "md", ...props }, ref) => (
    <Button
      ref={ref}
      iconOnly
      variant={variant}
      size={size}
      icon={icon}
      aria-label={label}
      tooltip={showTooltip ? label : undefined}
      {...props}
    />
  ),
);

IconButton.displayName = "IconButton";
