"use client";

import { useCallback, useState, type FC, type ReactNode } from "react";
import { CaptureMenuContext, type OpenCaptureMenu } from "./capture-menu-context";
import { CaptureMenu, type MenuAt } from "./capture-menu";

/** Partage un seul menu de capture entre les vignettes et la visionneuse d'une vue. */
export const CaptureMenuProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const open = useCallback<OpenCaptureMenu>((event, context, title) => {
    event.preventDefault();
    // Pas de clic droit propagé à un parent (ex. voile de la visionneuse).
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY, context, title });
  }, []);
  const close = useCallback(() => setMenu(null), []);
  return (
    <CaptureMenuContext.Provider value={open}>
      {children}
      <CaptureMenu at={menu} onClose={close} />
    </CaptureMenuContext.Provider>
  );
};
