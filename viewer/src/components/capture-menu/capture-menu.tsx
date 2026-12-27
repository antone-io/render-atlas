"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FC } from "react";
import { Check, Copy, Crosshair, ExternalLink, RefreshCw } from "lucide-react";
import { useStale } from "@/components/stale/stale-context";
import ContextMenu, { type ContextMenuItem } from "@/components/ui/context-menu";
import { hasMoved, type Anchor } from "@/libs/anchor";
import { copyText } from "@/libs/clipboard";
import {
  formatCaptureContext,
  imagePath,
  reportDirFromUrl,
  type CaptureContext,
} from "@/libs/capture-context";
import { reportUrl } from "@/libs/report-source";

/** Menu ouvert : position du curseur, son accroche à l'image, capture visée et nom du menu. */
export type MenuAt = {
  x: number;
  y: number;
  anchor: Anchor;
  context: CaptureContext;
  title: string;
  /** Page à refaire pour cette image. */
  pageId?: string;
};
type Props = { at: MenuAt | null; onClose: () => void };

// Taille des icônes du menu.
const ICON = "w-3.5 h-3.5";

/** Appelle `step` à chaque image d'écran. Rend l'arrêt. */
function everyFrame(step: () => void): () => void {
  let frame = requestAnimationFrame(function next() {
    frame = requestAnimationFrame(next);
    step();
  });
  return () => cancelAnimationFrame(frame);
}

/** Menu d'une capture (clic droit) : copier le contexte, le chemin, ouvrir ou refaire l'image. */
export const CaptureMenu: FC<Props> = ({ at, onClose }) => {
  // Retour court après une copie, à la place du menu fermé.
  const [done, setDone] = useState<{ anchor: Anchor; text: string } | null>(null);
  const { canRefresh, busy, refresh } = useStale();
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(null), 1400);
    return () => window.clearTimeout(t);
  }, [done]);

  // Le message suit l'image (déplacement, zoom, défilement) sans changer de taille. Écrit dans le
  // style : pas de rendu React par image d'écran.
  useLayoutEffect(() => {
    if (!done) return;
    const place = () => {
      const el = doneRef.current;
      if (!el) return;
      const point = done.anchor();
      el.style.visibility = point ? "visible" : "hidden";
      if (point) el.style.transform = `translate(${point.x}px, ${point.y}px)`;
    };
    place();
    return everyFrame(place);
  }, [done]);

  // Le menu ne suit pas : il se ferme dès que l'image bouge, quelle qu'en soit la cause.
  const { x, y, anchor } = at ?? {};
  useEffect(() => {
    if (x === undefined || y === undefined || !anchor) return;
    return everyFrame(() => {
      if (hasMoved({ x, y }, anchor())) onClose();
    });
  }, [x, y, anchor, onClose]);

  const copy = (text: string) => {
    if (!at) return;
    const { anchor } = at;
    void copyText(text).then((ok) => setDone({ anchor, text: ok ? "Copied" : "Copy failed" }));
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
    const { pageId } = at;
    // Seulement avec `render-atlas ui` : `view` et file:// ne lancent aucune capture.
    if (pageId && canRefresh)
      items.push({
        label: busy ? "Capture already running" : "Capture again",
        icon: <RefreshCw className={ICON} />,
        separator: true,
        disabled: busy,
        onClick: () => refresh([pageId]),
      });
  }

  return (
    <>
      {at && (
        <ContextMenu x={at.x} y={at.y} items={items} onClose={onClose} aria-label={at.title} />
      )}
      {done && (
        <div
          ref={doneRef}
          role="status"
          className="pointer-events-none fixed top-0 left-0 z-9999 flex min-h-7 items-center gap-2 rounded-menu border border-menu-border bg-menu px-3 py-1 text-ui text-fg shadow-dropdown"
        >
          <Check className={`${ICON} text-brand-light`} />
          {done.text}
        </div>
      )}
    </>
  );
};
