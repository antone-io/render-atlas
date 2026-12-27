"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FC } from "react";
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Focus,
  Layers,
  MessageSquare,
  MousePointer2,
  PanelTopOpen,
  Pointer,
  RefreshCw,
  SquareStack,
  type LucideIcon,
} from "lucide-react";
import { VARIANT_KEYS, type VariantKey } from "@core/report/states-types";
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
  /** Absent : menu d'une section entière du canevas, sans image à copier. */
  context?: CaptureContext;
  title: string;
  /** Page à refaire pour cette image, ou toutes celles de la section. */
  pageId?: string | string[];
};
type Props = { at: MenuAt | null; onClose: () => void };

// Taille des icônes du menu.
const ICON = "w-3.5 h-3.5";

/** Sous-menu « Variants » : états capturés pour cette page. */
const VARIANTS: Array<{ label: string; icon: LucideIcon; keys: VariantKey[] }> = [
  { label: "Hover", icon: MousePointer2, keys: ["hover"] },
  { label: "Focus", icon: Focus, keys: ["focus"] },
  { label: "Active", icon: Pointer, keys: ["active"] },
  { label: "Open menus", icon: PanelTopOpen, keys: ["open"] },
  { label: "Tooltips", icon: MessageSquare, keys: ["tooltip"] },
  { label: "All variants", icon: Layers, keys: [...VARIANT_KEYS] },
];

/** Appelle `step` à chaque image d'écran. Rend l'arrêt. */
function everyFrame(step: () => void): () => void {
  let frame = requestAnimationFrame(function next() {
    frame = requestAnimationFrame(next);
    step();
  });
  return () => cancelAnimationFrame(frame);
}

/** Menu d'une capture (clic droit) : copier le contexte, le chemin, ouvrir ou refaire l'image, ajouter des états. */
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

  const items: ContextMenuItem[] = [];
  const context = at?.context;
  if (context) {
    // Dossier du rapport connu en file:// seulement : chemin absolu, sinon relatif.
    const reportDir = reportDirFromUrl(window.location.href);
    const file = context.file;
    items.push(
      {
        label: "Copy context",
        icon: <Crosshair className={ICON} />,
        onClick: () => copy(formatCaptureContext(context, reportDir)),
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
    );
  }
  const pages = [at?.pageId ?? []].flat();
  // Seulement avec `render-atlas ui` : `view` et file:// ne lancent aucune capture.
  if (pages.length && canRefresh) {
    const again = context
      ? "Capture again"
      : `Capture section again (${pages.length} page${pages.length > 1 ? "s" : ""})`;
    items.push(
      {
        label: busy ? "Capture already running" : again,
        icon: <RefreshCw className={ICON} />,
        separator: Boolean(context),
        disabled: busy,
        onClick: () => refresh(pages),
      },
      {
        label: "Variants",
        icon: <SquareStack className={ICON} />,
        disabled: busy,
        items: VARIANTS.map(({ label, icon: Icon, keys }) => ({
          label,
          icon: <Icon className={ICON} />,
          separator: keys.length > 1,
          onClick: () => refresh(pages, keys),
        })),
      },
    );
  }

  return (
    <>
      {at && items.length > 0 && (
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
