"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FC } from "react";
import {
  Check,
  Clapperboard,
  Copy,
  Crosshair,
  ExternalLink,
  Focus,
  Globe,
  Layers,
  MessageSquare,
  MousePointer2,
  PanelTopOpen,
  Pointer,
  RefreshCw,
  SquareCheck,
  SquareStack,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { Removal } from "@core/report/shown";
import { VARIANT_KEYS, type VariantKey } from "@core/report/states-types";
import { useStale } from "@/components/stale/stale-context";
import ContextMenu, { type ContextMenuItem } from "@/components/ui/context-menu";
import { hasMoved, type Anchor } from "@/libs/anchor";
import { copyText } from "@/libs/clipboard";
import {
  formatCaptureContexts,
  imagePath,
  reportDirFromUrl,
  type CaptureContext,
} from "@/libs/capture-context";
import { reportUrl } from "@/libs/report-source";
import { markLabel, pagesFor, shownMark } from "@/libs/shown";

/** Menu ouvert : position du curseur, son accroche à l'image, capture visée et nom du menu. */
export type MenuAt = {
  x: number;
  y: number;
  anchor: Anchor;
  /** Liste : menu d'une section entière du canevas, le contexte de chacune de ses pages. */
  context: CaptureContext | CaptureContext[];
  title: string;
  /** Page à refaire pour cette image, ou toutes celles de la section. */
  pageId?: string | string[];
};
type Props = {
  at: MenuAt | null;
  onClose: () => void;
  /** Avant le retrait d'images : le canevas garde sa vue en place. */
  onRemove?: () => void;
};

// Taille des icônes du menu.
const ICON = "w-3.5 h-3.5";

/** Sous-menu « Variants » : états capturés pour cette page. */
const VARIANTS: Array<{ label: string; icon: LucideIcon; key: VariantKey }> = [
  { label: "Hover", icon: MousePointer2, key: "hover" },
  { label: "Focus", icon: Focus, key: "focus" },
  { label: "Active", icon: Pointer, key: "active" },
  { label: "Checked", icon: SquareCheck, key: "checked" },
  { label: "Open menus", icon: PanelTopOpen, key: "open" },
  { label: "Tooltips", icon: MessageSquare, key: "tooltip" },
];

/** Appelle `step` à chaque image d'écran. Rend l'arrêt. */
function everyFrame(step: () => void): () => void {
  let frame = requestAnimationFrame(function next() {
    frame = requestAnimationFrame(next);
    step();
  });
  return () => cancelAnimationFrame(frame);
}

/** Menu d'une capture (clic droit) : copier le contexte, le chemin, ouvrir l'image ou la page du site, refaire l'image, ajouter ou retirer des états. */
export const CaptureMenu: FC<Props> = ({ at, onClose, onRemove }) => {
  // Retour court après une copie, à la place du menu fermé.
  const [done, setDone] = useState<{ anchor: Anchor; text: string } | null>(null);
  const { report, canRefresh, busy, refresh, remove } = useStale();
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
  const section = Array.isArray(at?.context);
  if (at) {
    // Dossier du rapport connu en file:// seulement : chemin absolu, sinon relatif.
    const reportDir = reportDirFromUrl(window.location.href);
    const contexts = [at.context].flat();
    items.push({
      label: "Copy context",
      icon: <Crosshair className={ICON} />,
      disabled: !contexts.length,
      onClick: () => copy(formatCaptureContexts(contexts, reportDir)),
    });
    const file = section ? null : contexts[0]?.file;
    if (!section)
      items.push(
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
    // Une section peut avoir une adresse par langue : la ligne n'y est qu'avec une seule.
    const [url, other] = new Set(contexts.map((ctx) => ctx.url));
    if (url && !other && /^https?:/.test(url))
      items.push({
        label: "Open in browser",
        icon: <Globe className={ICON} />,
        href: url,
        target: "_blank",
      });
  }
  const pages = [at?.pageId ?? []].flat();
  // Seulement avec `render-atlas ui` : `view` et file:// ne lancent aucune capture.
  if (pages.length && canRefresh) {
    const again = section
      ? `Capture section again (${pages.length} page${pages.length > 1 ? "s" : ""})`
      : "Capture again";
    const { shown } = report ?? {};
    const take = (removal: Omit<Removal, "pages">, from: string[]) => {
      onRemove?.();
      remove({ pages: from, ...removal });
    };
    const withVariants = pages.filter((id) => shown?.variants[id]?.length);
    const scenarios = shownMark(shown, pages, "scenarios");
    items.push(
      {
        label: busy ? "Capture already running" : again,
        icon: <RefreshCw className={ICON} />,
        separator: true,
        disabled: busy,
        onClick: () => refresh(pages),
      },
      {
        label: "Variants",
        icon: <SquareStack className={ICON} />,
        disabled: busy,
        items: [
          ...VARIANTS.flatMap(({ label, icon: Icon, key }): ContextMenuItem[] => {
            // « Checked » : pas de ligne quand la capture n'a vu aucune case.
            const own = pagesFor(shown, pages, key);
            if (!own.length) return [];
            const mark = shownMark(shown, own, key);
            const item: ContextMenuItem = {
              label: markLabel(label, mark, own.length),
              icon: <Icon className={ICON} />,
              checked: mark.checked,
              // Cochée, même en partie : un clic retire ce qui est montré.
              onClick: () =>
                mark.checked ? take({ variants: [key] }, mark.on) : refresh(own, [key]),
            };
            return [item];
          }),
          {
            label: "Capture all variants",
            icon: <Layers className={ICON} />,
            separator: true,
            onClick: () => refresh(pages, [...VARIANT_KEYS]),
          },
          {
            label: "Remove all variants",
            icon: <Trash2 className={ICON} />,
            disabled: !withVariants.length,
            onClick: () => take({ variants: [...VARIANT_KEYS] }, withVariants),
          },
        ],
      },
      // Les scénarios se jouent avec leur page (« Capture again ») : rien à cocher sans eux.
      ...(scenarios.checked
        ? [
            {
              label: markLabel("Scenarios", scenarios, pages.length),
              icon: <Clapperboard className={ICON} />,
              checked: scenarios.checked,
              disabled: busy,
              onClick: () => take({ scenarios: true }, scenarios.on),
            },
          ]
        : []),
    );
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
