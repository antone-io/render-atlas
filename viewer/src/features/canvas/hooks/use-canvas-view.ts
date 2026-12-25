"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Rect } from "../libs/layout";
import {
  centerOnMini,
  easeOut,
  interpolate,
  MAX_Z,
  targetFor,
  wheelDelta,
  wheelZoomFactor,
  zoomAt,
  zoomClasses,
  zoomReset,
  type Area,
  type View,
} from "../libs/view";
import styles from "../canvas.module.css";

type Options = {
  viewportRef: RefObject<HTMLDivElement | null>;
  worldRef: RefObject<HTMLDivElement | null>;
  /** Panneau de sélection : la zone qu'il couvre ne compte pas pour cadrer. */
  panelRef: RefObject<HTMLElement | null>;
  /**
   * Clic sur une capture (index) ou sur le vide (-1) ; `double` : second clic rapide.
   * `point` : position du clic dans la fenêtre (menu de la capture).
   */
  onTap: (index: number, double: boolean, point: { x: number; y: number }) => void;
};

export type CanvasView = {
  /** Vue courante, lue par la mini-carte (pas d'état React : le déplacement ne rend rien). */
  view: RefObject<View>;
  zoom: number;
  area: () => Area;
  go: (target: View, animate: boolean) => void;
  fit: (rect: Rect, pad: number, maxZ?: number, animate?: boolean) => void;
  zoomBy: (f: number) => void;
  zoomTo100: () => void;
  centerMini: (bounds: Rect, k: number, mx: number, my: number) => void;
  /** Rappel à chaque image de la vue (mini-carte). */
  onFrame: RefObject<(() => void) | null>;
  /** Vrai dès que l'utilisateur a bougé la vue : la relance de la disposition ne recadre plus. */
  touched: RefObject<boolean>;
};

/** Largeur libre à côté du panneau de sélection sous laquelle on cadre sur toute la vue. */
const MIN_FREE_WIDTH = 240;
const ZOOM_CLASSES = { zs: styles.zs, zr: styles.zr, zh: styles.zh, px: styles.px } as const;

/**
 * Zoom (molette avec Ctrl, pincement), déplacement (glisser, Espace + glisser, molette), animations.
 * Un seul conteneur transformé : rien n'est recalculé par image au déplacement.
 */
export function useCanvasView({ viewportRef, worldRef, panelRef, onTap }: Options): CanvasView {
  const view = useRef<View>({ x: 0, y: 0, z: 1 });
  const onFrame = useRef<(() => void) | null>(null);
  const touched = useRef(false);
  const tapRef = useRef(onTap);
  const [zoom, setZoom] = useState(1);
  const frame = useRef(0);
  const anim = useRef(0);
  const idle = useRef(0);
  const lastZ = useRef(0);

  useEffect(() => {
    tapRef.current = onTap;
  }, [onTap]);

  const area = useCallback((): Area => {
    const vp = viewportRef.current;
    if (!vp) return { w: 1, h: 1 };
    const r = vp.getBoundingClientRect();
    const panel = panelRef.current;
    const cover = panel && !panel.hidden ? r.right - panel.getBoundingClientRect().left + 16 : 0;
    const free = r.width - Math.max(0, cover);
    // Fenêtre étroite : le panneau couvre presque tout, cadrer à côté donnerait un zoom de 2 %.
    return { w: Math.max(1, free < MIN_FREE_WIDTH ? r.width : free), h: r.height };
  }, [viewportRef, panelRef]);

  const apply = useCallback(() => {
    frame.current = 0;
    const world = worldRef.current;
    if (!world) return;
    const { x, y, z } = view.current;
    world.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    if (z !== lastZ.current) {
      lastZ.current = z;
      world.style.setProperty("--ls", String(z < 1 ? 1 / z : 1));
      world.style.setProperty("--iz", String(1 / z));
      for (const [key, on] of Object.entries(zoomClasses(z)))
        world.classList.toggle(ZOOM_CLASSES[key as keyof typeof ZOOM_CLASSES]!, on);
      setZoom(z);
    }
    world.classList.add(styles.moving!);
    window.clearTimeout(idle.current);
    // Fin du mouvement : will-change retiré, le navigateur redessine net au zoom atteint.
    idle.current = window.setTimeout(() => world.classList.remove(styles.moving!), 200);
    onFrame.current?.();
  }, [worldRef]);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(apply);
  }, [apply]);

  const stopAnim = useCallback(() => {
    if (anim.current) cancelAnimationFrame(anim.current);
    anim.current = 0;
  }, []);

  const go = useCallback(
    (target: View, animate: boolean) => {
      stopAnim();
      if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        view.current = target;
        schedule();
        return;
      }
      const from = { ...view.current };
      const a = area();
      const t0 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 260);
        view.current = interpolate(from, target, a, easeOut(k));
        apply();
        anim.current = k < 1 ? requestAnimationFrame(step) : 0;
      };
      anim.current = requestAnimationFrame(step);
    },
    [apply, area, schedule, stopAnim],
  );

  const fit = useCallback(
    (rect: Rect, pad: number, maxZ = MAX_Z, animate = true) =>
      go(targetFor(rect, area(), pad, maxZ), animate),
    [area, go],
  );

  const zoomBy = useCallback(
    (f: number) => {
      stopAnim();
      touched.current = true;
      const a = area();
      view.current = zoomAt(view.current, f, a.w / 2, a.h / 2);
      schedule();
    },
    [area, schedule, stopAnim],
  );

  const zoomTo100 = useCallback(() => {
    touched.current = true;
    go(zoomReset(view.current, area()), true);
  }, [area, go]);

  const centerMini = useCallback(
    (bounds: Rect, k: number, mx: number, my: number) => {
      stopAnim();
      touched.current = true;
      view.current = centerOnMini(view.current, area(), bounds, k, mx, my);
      schedule();
    },
    [area, schedule, stopAnim],
  );

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    let space = false;
    let drag: {
      id: number;
      sx: number;
      sy: number;
      x: number;
      y: number;
      moved: boolean;
      pan: boolean;
      i: number;
    } | null = null;
    let tap = { i: -1, t: 0 };
    let gestureScale = 1;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1) return;
      stopAnim();
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) active.blur();
      const it = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
      drag = {
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        x: view.current.x,
        y: view.current.y,
        moved: false,
        pan: space || e.button === 1,
        i: it ? Number(it.dataset.i) : -1,
      };
      vp.setPointerCapture(e.pointerId);
      if (drag.pan) vp.classList.add(styles.grabbing!);
      e.preventDefault();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) > 3) {
        drag.moved = true;
        touched.current = true;
        vp.classList.add(styles.grabbing!);
      }
      if (drag.moved) {
        view.current = { ...view.current, x: drag.x + dx, y: drag.y + dy };
        schedule();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      vp.classList.remove(styles.grabbing!);
      if (d.moved || d.pan || e.type === "pointercancel") return;
      const now = performance.now();
      const double = d.i >= 0 && tap.i === d.i && now - tap.t < 400;
      tap = double ? { i: -1, t: 0 } : { i: d.i, t: now };
      tapRef.current(d.i, double, { x: e.clientX, y: e.clientY });
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopAnim();
      touched.current = true;
      let { dx, dy } = wheelDelta(e, { w: vp.clientWidth, h: vp.clientHeight });
      if (e.ctrlKey || e.metaKey) {
        // Pincement du pavé tactile : le navigateur l'envoie comme molette avec Ctrl.
        const r = vp.getBoundingClientRect();
        view.current = zoomAt(
          view.current,
          wheelZoomFactor(dy),
          e.clientX - r.left,
          e.clientY - r.top,
        );
      } else {
        if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
        view.current = { ...view.current, x: view.current.x - dx, y: view.current.y - dy };
      }
      schedule();
    };
    // Safari : pincement en événements gesture*.
    type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureScale = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as GestureEvent;
      const r = vp.getBoundingClientRect();
      touched.current = true;
      view.current = zoomAt(
        view.current,
        g.scale / gestureScale,
        g.clientX - r.left,
        g.clientY - r.top,
      );
      gestureScale = g.scale;
      schedule();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code !== "Space" ||
        (e.target as HTMLElement | null)?.closest?.("input, textarea, select, button")
      )
        return;
      e.preventDefault();
      if (!space) {
        space = true;
        vp.classList.add(styles.grab!);
      }
    };
    const endSpace = () => {
      space = false;
      vp.classList.remove(styles.grab!);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") endSpace();
    };

    vp.addEventListener("pointerdown", onDown);
    vp.addEventListener("pointermove", onMove);
    vp.addEventListener("pointerup", onUp);
    vp.addEventListener("pointercancel", onUp);
    vp.addEventListener("wheel", onWheel, { passive: false });
    vp.addEventListener("gesturestart", onGestureStart);
    vp.addEventListener("gesturechange", onGestureChange);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", endSpace);
    window.addEventListener("resize", schedule);
    return () => {
      vp.removeEventListener("pointerdown", onDown);
      vp.removeEventListener("pointermove", onMove);
      vp.removeEventListener("pointerup", onUp);
      vp.removeEventListener("pointercancel", onUp);
      vp.removeEventListener("wheel", onWheel);
      vp.removeEventListener("gesturestart", onGestureStart);
      vp.removeEventListener("gesturechange", onGestureChange);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", endSpace);
      window.removeEventListener("resize", schedule);
      stopAnim();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      window.clearTimeout(idle.current);
    };
  }, [viewportRef, schedule, stopAnim]);

  return { view, zoom, area, go, fit, zoomBy, zoomTo100, centerMini, onFrame, touched };
}
