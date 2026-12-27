import { createContext, useContext, type MouseEvent } from "react";
import type { CaptureContext } from "@/libs/capture-context";

/** Ouvre le menu d'une capture au curseur (clic droit), à la place du menu du navigateur. */
export type OpenCaptureMenu = (
  event: MouseEvent,
  context: CaptureContext,
  title: string,
  /** Page à refaire pour cette image (`pageId` du rapport). */
  pageId?: string,
) => void;

// Hors d'un CaptureMenuProvider : le menu du navigateur reste.
export const CaptureMenuContext = createContext<OpenCaptureMenu | null>(null);

/** Gestionnaire `onContextMenu` d'une image de capture. */
export function useCaptureMenu(context: CaptureContext, title: string, pageId?: string) {
  const open = useContext(CaptureMenuContext);
  return open ? (event: MouseEvent) => open(event, context, title, pageId) : undefined;
}
