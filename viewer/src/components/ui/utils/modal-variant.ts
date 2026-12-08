// Repris de RenderFlow : src/components/ui/display/utils/modal-variant.ts (inchangé).
import { createContext } from "react";

/**
 * Variante de la `Modal` qui entoure un `ModalFooter`. En `form`, le pied se
 * pose sous le puits, dans le cadre (modèle Coolify), même rendu par l'appelant.
 */
export const ModalVariantContext = createContext<"default" | "form">("default");
