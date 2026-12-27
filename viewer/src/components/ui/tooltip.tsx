"use client";

import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { TooltipBubble } from "@/components/ui/tooltip-bubble";
import { cn } from "@/libs/cn";
import { MENU_PANEL_CLASS } from "@/libs/menu";

type TooltipSide = "top" | "right";

/** Survol et focus ignorés pendant ce délai après un toucher (ms). */
const TOUCH_IGNORE_MS = 1000;

interface TooltipProps {
  children: ReactNode;
  content: ReactNode;
  side?: TooltipSide;
  triggerClassName?: string;
  onShow?: () => boolean;
  /** Panneau de menu (modèle Coolify, `MENU_PANEL_CLASS`) sans flèche : carte riche (profil). */
  panel?: boolean;
  /** Bulle montée seulement quand elle s'ouvre : pour des centaines de déclencheurs (canevas). */
  lazy?: boolean;
}

interface TooltipPosition {
  top: number;
  left: number;
}

export interface ComputeTopPositionArgs {
  triggerRect: {
    top: number;
    left: number;
    right: number;
    width: number;
    height: number;
    bottom?: number;
  };
  tooltipWidth: number;
  /** Hauteur de la bulle : sans place au-dessus du déclencheur, elle passe dessous. */
  tooltipHeight?: number;
  viewportWidth: number;
  padding?: number;
}

export interface ComputeTopPositionResult {
  top: number;
  left: number;
  arrowOffsetPx: number;
  /** Bulle posée sous le déclencheur (bord haut de l'écran trop proche). */
  below: boolean;
}

export function computeTopPosition({
  triggerRect,
  tooltipWidth,
  tooltipHeight = 0,
  viewportWidth,
  padding = 8,
}: ComputeTopPositionArgs): ComputeTopPositionResult {
  const triggerCenterX = triggerRect.left + triggerRect.width / 2;
  let left = triggerCenterX;

  const tooltipLeft = left - tooltipWidth / 2;
  if (tooltipLeft < padding) left += padding - tooltipLeft;

  const tooltipRight = left + tooltipWidth / 2;
  if (tooltipRight > viewportWidth - padding) left -= tooltipRight - (viewportWidth - padding);

  // Arrow should point to trigger center; compute its offset from tooltip body left edge
  const tooltipBodyLeft = left - tooltipWidth / 2;
  const arrowOffsetPx = Math.max(4, Math.min(tooltipWidth - 4, triggerCenterX - tooltipBodyLeft));

  // Pas de place au-dessus (bouton collé au haut de l'écran) : bulle sous le déclencheur
  const below = triggerRect.top - 12 - tooltipHeight < padding;
  const bottom = triggerRect.bottom ?? triggerRect.top + triggerRect.height;
  return { top: below ? bottom + 12 : triggerRect.top - 12, left, arrowOffsetPx, below };
}

export default function Tooltip({
  children,
  content,
  side = "top",
  triggerClassName,
  onShow,
  panel = false,
  lazy = false,
}: TooltipProps) {
  const [mounted, setMounted] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>({
    top: 0,
    left: 0,
  });
  const [arrowOffsetPx, setArrowOffsetPx] = useState<number | null>(null);
  const [below, setBelow] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  // Toucher : pas de bulle (le survol et le focus émulés la laissaient affichée après le tap).
  const touchedAtRef = useRef(0);
  const show = () => {
    if (Date.now() - touchedAtRef.current < TOUCH_IGNORE_MS) return;
    if (!onShow || onShow()) setIsVisible(true);
  };

  useLayoutEffect(() => {
    if (isVisible && triggerRef.current && tooltipRef.current) {
      const triggerRect = triggerRef.current.getBoundingClientRect();
      const tooltipRect = tooltipRef.current.getBoundingClientRect();

      if (side === "right") {
        setPosition({
          top: triggerRect.top + triggerRect.height / 2,
          left: triggerRect.right + 10,
        });
        return;
      }

      const result = computeTopPosition({
        triggerRect,
        tooltipWidth: tooltipRect.width,
        tooltipHeight: tooltipRect.height,
        viewportWidth: window.innerWidth,
      });

      setPosition({ top: result.top, left: result.left });
      setArrowOffsetPx(result.arrowOffsetPx);
      setBelow(result.below);
    }
  }, [isVisible, side]);

  const isRight = side === "right";
  const arrowLeft = arrowOffsetPx !== null ? `${arrowOffsetPx}px` : "50%";
  const arrowTranslateX =
    arrowOffsetPx !== null ? "translateX(-50%) rotate(45deg)" : "translateX(-50%) rotate(45deg)";

  return (
    <>
      <span
        ref={triggerRef}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          touchedAtRef.current = Date.now();
          setIsVisible(false);
        }}
        onMouseEnter={show}
        onMouseLeave={() => setIsVisible(false)}
        // Clavier : la bulle s'ouvre aussi au focus du déclencheur.
        onFocus={show}
        onBlur={() => setIsVisible(false)}
        className={cn("inline-flex shrink-0 self-center", triggerClassName)}
      >
        {children}
      </span>

      {mounted &&
        (!lazy || isVisible) &&
        createPortal(
          <div
            ref={tooltipRef}
            className="fixed z-9999 pointer-events-none"
            style={
              isRight
                ? {
                    top: position.top,
                    left: position.left,
                    opacity: isVisible ? 1 : 0,
                    transform: `translateY(-50%) translateX(${isVisible ? "0" : "-4px"})`,
                    transition: "opacity 150ms ease, transform 150ms ease",
                  }
                : {
                    top: position.top,
                    left: position.left,
                    opacity: isVisible ? 1 : 0,
                    transform: below
                      ? `translateX(-50%) translateY(${isVisible ? "0" : "-6px"})`
                      : `translateX(-50%) translateY(${isVisible ? "-100%" : "calc(-100% + 6px)"})`,
                    transition: "opacity 150ms ease, transform 150ms ease",
                  }
            }
          >
            {panel ? (
              <div className={cn(MENU_PANEL_CLASS, "text-xs text-fg")}>{content}</div>
            ) : (
              <TooltipBubble
                isRight={isRight}
                below={below}
                arrowLeft={arrowLeft}
                arrowTransform={arrowTranslateX}
              >
                {content}
              </TooltipBubble>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
