import type { FC, ReactNode } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { ShortcutsPopover } from "./shortcuts-popover";

type Props = {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFit: () => void;
};

const button =
  "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-white";

const Divider: FC = () => <span className="mx-1 h-4 w-px bg-white/10" aria-hidden />;

const ZoomButton: FC<{
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}> = ({ label, onClick, children, className = "" }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className={`${button} ${className}`}
  >
    {children}
  </button>
);

export const ZoomBar: FC<Props> = ({ zoom, onZoomIn, onZoomOut, onReset, onFit }) => (
  <div className="absolute bottom-4 left-4 z-20 flex items-center gap-0.5 rounded-xl border border-white/10 bg-neutral-900/95 p-1 shadow-2xl backdrop-blur">
    <ZoomButton label="Zoom out (-)" onClick={onZoomOut}>
      <Minus className="size-3.5" />
    </ZoomButton>
    <ZoomButton label="Zoom to 100% (Shift+0)" onClick={onReset} className="min-w-14 tabular-nums">
      {Math.round(zoom * 100)}%
    </ZoomButton>
    <ZoomButton label="Zoom in (+)" onClick={onZoomIn}>
      <Plus className="size-3.5" />
    </ZoomButton>
    <Divider />
    <ZoomButton label="Fit all (Shift+1)" onClick={onFit}>
      <Maximize className="size-3.5" />
      Fit all
    </ZoomButton>
    <Divider />
    <ShortcutsPopover />
  </div>
);
