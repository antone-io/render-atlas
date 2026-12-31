import { useEffect, useState, type FC, type ReactNode } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/libs/cn";
import { FLOATING_PANEL_CLASS } from "@/libs/menu";
import type { CanvasView } from "../hooks/use-canvas-view";
import { ShortcutsPopover } from "./shortcuts-popover";

type Props = {
  view: Pick<CanvasView, "view" | "onZoom">;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFit: () => void;
  /** Boutons ajoutés avant les raccourcis (annuler, refaire). */
  children?: ReactNode;
};

const Divider: FC = () => <span className="mx-1 h-4 w-px bg-divider" aria-hidden />;

/** Zoom affiché : seul ce texte est rendu à chaque pas de zoom. */
const ZoomText: FC<Pick<Props, "view">> = ({ view: { view, onZoom } }) => {
  const [zoom, setZoom] = useState(() => view.current.z);
  useEffect(() => {
    onZoom.current = setZoom;
    // Zoom changé entre le premier rendu et cet abonnement.
    setZoom(view.current.z);
    return () => {
      onZoom.current = null;
    };
  }, [view, onZoom]);
  return <>{zoom < 0.01 ? (zoom * 100).toFixed(1) : Math.round(zoom * 100)}%</>;
};

/** Barre de zoom en bas à gauche du canevas. */
export const ZoomBar: FC<Props> = ({ view, onZoomIn, onZoomOut, onReset, onFit, children }) => (
  <div
    className={cn(
      FLOATING_PANEL_CLASS,
      "absolute bottom-4 left-4 z-20 flex items-center gap-0.5 p-1",
    )}
  >
    <IconButton size="sm" icon={<Minus />} label="Zoom out (-)" onClick={onZoomOut} />
    <Button
      variant="ghost"
      size="sm"
      tooltip="Zoom to 100% (Shift+0)"
      onClick={onReset}
      className="min-w-14 tabular-nums"
    >
      <ZoomText view={view} />
    </Button>
    <IconButton size="sm" icon={<Plus />} label="Zoom in (+)" onClick={onZoomIn} />
    <Divider />
    <Button
      variant="ghost"
      size="sm"
      icon={<Maximize />}
      tooltip="Fit all (Shift+1)"
      onClick={onFit}
    >
      Fit all
    </Button>
    <Divider />
    {children}
    <ShortcutsPopover />
  </div>
);
