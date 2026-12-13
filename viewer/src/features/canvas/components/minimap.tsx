"use client";

import { useEffect, useRef, type FC } from "react";
import type { CanvasView } from "../hooks/use-canvas-view";
import type { CanvasLayout } from "../libs/layout";
import { cn } from "@/libs/cn";
import { FLOATING_PANEL_CLASS } from "@/libs/menu";
import { miniScale, miniViewport } from "../libs/view";

// Dessin sur <canvas> : pas de classes Tailwind, valeurs des jetons de globals.css.
const SECTION = "#1f1f1f"; // proche de --color-coolgray-100
const PAGE = "#5c5c5c";
const CAPTURE = "#454545";
const ACCENT = "#a391ff"; // --color-brand-light
const ACCENT_FILL = "rgb(163 145 255 / 0.14)";

type Props = { layout: CanvasLayout; selected: number; view: CanvasView };

/** Mini-carte : fond dessiné une fois par disposition, cadre de la vue redessiné à chaque image. */
export const Minimap: FC<Props> = ({ layout, selected, view }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { onFrame, centerMini, area } = view;
  const viewRef = view.view;

  useEffect(() => {
    const mini = canvasRef.current;
    if (!mini) return;
    const b = layout.bounds;
    const dpr = devicePixelRatio || 1;
    const { k, w, h } = miniScale(b);
    const base = document.createElement("canvas");
    for (const c of [mini, base]) {
      c.width = w * dpr;
      c.height = h * dpr;
    }
    mini.style.width = `${w}px`;
    mini.style.height = `${h}px`;
    const r = (o: { x: number; y: number; w: number; h: number }) =>
      [(o.x - b.x) * k, (o.y - b.y) * k, Math.max(1, o.w * k), Math.max(1, o.h * k)] as const;
    const g = base.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    g.fillStyle = SECTION;
    for (const s of layout.sections) g.fillRect(...r(s));
    for (const it of layout.items) {
      g.fillStyle = it.kind === "page" ? PAGE : CAPTURE;
      g.fillRect(...r(it));
    }
    const draw = () => {
      const ctx = mini.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, mini.width, mini.height);
      ctx.drawImage(base, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const it = selected >= 0 ? layout.items[selected] : undefined;
      if (it) {
        ctx.fillStyle = ACCENT;
        ctx.fillRect(
          (it.x - b.x) * k,
          (it.y - b.y) * k,
          Math.max(2, it.w * k),
          Math.max(2, it.h * k),
        );
      }
      // Cadre de la vue : toute la zone du canevas, panneau compris.
      const vp = mini.closest("[data-canvas-stage]")?.getBoundingClientRect();
      const v = miniViewport(
        viewRef.current,
        { w: vp?.width ?? area().w, h: vp?.height ?? area().h },
        b,
        k,
      );
      ctx.fillStyle = ACCENT_FILL;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1.5;
      ctx.fillRect(v.x, v.y, v.w, v.h);
      ctx.strokeRect(v.x, v.y, v.w, v.h);
    };
    onFrame.current = draw;
    draw();

    const move = (e: PointerEvent) => {
      const rect = mini.getBoundingClientRect();
      centerMini(b, k, e.clientX - rect.left, e.clientY - rect.top);
    };
    const onDown = (e: PointerEvent) => {
      mini.setPointerCapture(e.pointerId);
      move(e);
    };
    const onMove = (e: PointerEvent) => {
      if (mini.hasPointerCapture(e.pointerId)) move(e);
    };
    mini.addEventListener("pointerdown", onDown);
    mini.addEventListener("pointermove", onMove);
    return () => {
      if (onFrame.current === draw) onFrame.current = null;
      mini.removeEventListener("pointerdown", onDown);
      mini.removeEventListener("pointermove", onMove);
    };
  }, [layout, selected, onFrame, centerMini, area, viewRef]);

  return (
    <div className={cn(FLOATING_PANEL_CLASS, "absolute right-4 bottom-4 z-20 p-1.5")}>
      <canvas ref={canvasRef} aria-label="Minimap" className="block cursor-pointer touch-none" />
    </div>
  );
};
