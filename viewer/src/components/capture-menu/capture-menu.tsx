"use client";

import { useEffect, useState, type FC } from "react";
import { Check, Copy, Crosshair, ExternalLink } from "lucide-react";
import ContextMenu, { type ContextMenuItem } from "@/components/ui/context-menu";
import { copyText } from "@/libs/clipboard";
import {
  formatCaptureContext,
  imagePath,
  reportDirFromUrl,
  type CaptureContext,
} from "@/libs/capture-context";
import { reportUrl } from "@/libs/report-source";

/** Menu ouvert : position du curseur, capture visée et nom accessible du menu. */
export type MenuAt = { x: number; y: number; context: CaptureContext; title: string };
type Props = { at: MenuAt | null; onClose: () => void };

// Taille des icônes des menus de RenderFlow (`lightbox-context-menu.tsx`).
const ICON = "w-3.5 h-3.5";

/** Menu d'une capture (clic droit) : copier le contexte, le chemin, ouvrir l'image. */
export const CaptureMenu: FC<Props> = ({ at, onClose }) => {
  // Retour court après une copie, à la place du menu fermé.
  const [done, setDone] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(null), 1400);
    return () => window.clearTimeout(t);
  }, [done]);

  const copy = (text: string) => {
    if (!at) return;
    const { x, y } = at;
    void copyText(text).then((ok) => setDone({ x, y, text: ok ? "Copied" : "Copy failed" }));
  };

  let items: ContextMenuItem[] = [];
  if (at) {
    // Dossier du rapport connu en file:// seulement : chemin absolu, sinon relatif.
    const reportDir = reportDirFromUrl(window.location.href);
    const file = at.context.file;
    items = [
      {
        label: "Copy context",
        icon: <Crosshair className={ICON} />,
        onClick: () => copy(formatCaptureContext(at.context, reportDir)),
      },
      {
        label: "Copy image path",
        icon: <Copy className={ICON} />,
        disabled: !file,
        onClick: () => file && copy(imagePath(file, reportDir)),
      },
      {
        label: "Open image",
        icon: <ExternalLink className={ICON} />,
        disabled: !file,
        href: file ? reportUrl(file) : undefined,
        target: "_blank",
      },
    ];
  }

  return (
    <>
      {at && (
        <ContextMenu x={at.x} y={at.y} items={items} onClose={onClose} aria-label={at.title} />
      )}
      {done && (
        <div
          role="status"
          className="pointer-events-none fixed z-9999 flex min-h-6 items-center gap-2 rounded-[0.625rem] border border-white/10 bg-elevated px-3 py-1 text-xs leading-4 text-default shadow-md"
          style={{ left: done.x, top: done.y }}
        >
          <Check className={`${ICON} text-primary`} />
          {done.text}
        </div>
      )}
    </>
  );
};
