"use client";

// Repris de RenderFlow : src/components/ui/display/modal.tsx, restylé façon Coolify (P4 « Modals ») :
// anatomie de carte (boîte, ligne de titre, puits), ombre `modal`, bord fin seul.
// Adaptation : import de cn. Échap : géré par le Dialog de Headless UI (onClose), comme dans RenderFlow.

import { Dialog, DialogPanel } from "@headlessui/react";
import type { FormEvent, ReactNode } from "react";

import { cn } from "@/libs/cn";

import { ModalBody } from "./modal-body";
import { ModalFooter } from "./modal-footer";
import { ModalHeader } from "./modal-header";
import { ModalVariantContext } from "./utils/modal-variant";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  icon?: ReactNode;
  /** Classes passées à la tuile `Tag` qui enveloppe l'icône du header (ex: retirer le fond : `bg-transparent border-0 shadow-none after:hidden`). */
  iconClassName?: string;
  showCloseButton?: boolean;
  maxWidth?: "sm" | "md" | "lg" | "2xl" | "4xl" | "7xl";
  background?: "card" | "elevated";
  zIndex?: string | number;
  overflow?: "hidden" | "visible";
  /**
   * `default` : panneau historique (en-tête `p-4`, contenu libre).
   * `form` : modèle Coolify, cadre `card-frame` + petit titre + puits
   * `ModalBody` (champs en variante `settings`). `background` est ignoré.
   */
  variant?: "default" | "form";
  /**
   * `form` : actions d'en-tête (petits `Button subtle` `sm`), à gauche du
   * bouton fermer. Ex. zoom de la visionneuse de capture.
   */
  headerActions?: ReactNode;
  /** Boutons du pied (`ModalFooter`, alignés à droite). `form` : sous le puits. */
  footer?: ReactNode;
  /** Contenu et pied dans un `<form>` : Entrée dans un champ valide. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * `form` : contenu long. Le panneau est borné à l'écran et seul le puits
   * défile (`ModalBody scroll`) : en-tête et pied restent visibles.
   */
  scroll?: boolean;
  /**
   * `form` : les enfants rendent eux-mêmes `ModalBody` puis `ModalFooter`
   * (formulaire porté par l'enfant). Le pied reste sous le puits.
   */
  customBody?: boolean;
  children: ReactNode;
  className?: string;
}

const maxWidthMap = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
  "7xl": "max-w-7xl",
};

interface ModalContentProps {
  variant: "default" | "form";
  footer?: ReactNode;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  scroll?: boolean;
  customBody?: boolean;
  children: ReactNode;
}

function renderContent({
  variant,
  footer,
  onSubmit,
  scroll,
  customBody,
  children,
}: ModalContentProps) {
  const isForm = variant === "form";
  const footerNode = footer ? (
    <ModalFooter className={isForm ? undefined : "mx-4 mb-4"}>{footer}</ModalFooter>
  ) : null;
  // `form` : puits puis pied sous le puits, dans le cadre (modèle Coolify).
  const body = isForm && !customBody ? <ModalBody scroll={scroll}>{children}</ModalBody> : children;
  const content = (
    <>
      {body}
      {footerNode}
    </>
  );
  if (!onSubmit) return content;
  return (
    <form
      className={isForm ? "flex min-h-0 flex-1 flex-col" : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(event);
      }}
    >
      {content}
    </form>
  );
}

interface PanelClassOptions {
  isForm: boolean;
  scroll?: boolean;
  maxWidth: keyof typeof maxWidthMap;
  background: "card" | "elevated";
  overflow: "hidden" | "visible";
  className?: string;
}

function panelClassName({
  isForm,
  scroll,
  maxWidth,
  background,
  overflow,
  className,
}: PanelClassOptions) {
  return cn(
    "w-full rounded-xl border border-hairline shadow-modal",
    isForm &&
      "flex flex-col bg-card-frame p-1.5 duration-200 ease-out data-closed:scale-95 data-closed:opacity-0",
    isForm && scroll && "max-h-full",
    maxWidthMap[maxWidth],
    !isForm && (background === "card" ? "bg-card" : "bg-menu"),
    overflow === "hidden" && "overflow-hidden",
    className,
  );
}

export default function Modal({
  isOpen,
  onClose,
  title,
  icon,
  iconClassName,
  showCloseButton = true,
  maxWidth = "md",
  background = "card",
  zIndex = "z-50",
  overflow = "visible",
  variant = "default",
  headerActions,
  footer,
  onSubmit,
  scroll,
  customBody,
  children,
  className,
}: ModalProps) {
  const zIndexStyle = typeof zIndex === "number" ? { zIndex } : undefined;
  const zIndexClass = typeof zIndex === "string" ? zIndex : undefined;
  const isForm = variant === "form";

  return (
    <Dialog
      open={isOpen}
      // Menu du clic droit ouvert dans le modal : Échap ou clic dehors ferme le menu seul.
      onClose={() => {
        if (!document.querySelector("[data-context-menu]")) onClose();
      }}
      className={cn("relative", zIndexClass)}
      style={zIndexStyle}
    >
      <div
        className={cn(
          "fixed inset-0 animate-fade-in",
          isForm ? "bg-black/60 backdrop-blur-xs" : "bg-black/70 backdrop-blur-sm",
        )}
        aria-hidden="true"
      />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel
          transition={isForm}
          className={panelClassName({
            isForm,
            scroll,
            maxWidth,
            background,
            overflow,
            className,
          })}
        >
          {title && (
            <ModalHeader
              title={title}
              icon={icon}
              iconClassName={iconClassName}
              showCloseButton={showCloseButton}
              onClose={onClose}
              variant={variant}
              actions={headerActions}
            />
          )}
          <ModalVariantContext.Provider value={variant}>
            {renderContent({ variant, footer, onSubmit, scroll, customBody, children })}
          </ModalVariantContext.Provider>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
