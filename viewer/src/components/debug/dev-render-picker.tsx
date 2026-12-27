"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, type FC } from "react";

// Condition littérale : le paquet n'entre jamais dans l'export statique. `ssr: false` : le bouton
// calcule sa position dans le navigateur.
const RenderPickerButton =
  process.env.NODE_ENV !== "production"
    ? dynamic(() => import("@antone-io/render-picker/react").then((m) => m.RenderPickerButton), {
        ssr: false,
      })
    : null;

/** Bouton Render Picker (dev seulement) : copie la page, le composant et le fichier d'un élément. */
export const DevRenderPicker: FC = () => {
  const pathname = usePathname();

  // Clic → source dans l'éditeur, et noms des composants. Pas dans `instrumentation-client.ts` :
  // des attributs ajoutés avant l'hydratation feraient une erreur React.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void import("@antone-io/render-picker/client").then(({ initRenderPicker }) => {
      if (!cancelled) stop = initRenderPicker();
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return RenderPickerButton ? <RenderPickerButton pathname={pathname} /> : null;
};
