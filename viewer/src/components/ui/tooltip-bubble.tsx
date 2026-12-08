"use client";

// Repris de RenderFlow : src/components/ui/feedback/tooltip-bubble.tsx (import de la copie locale).

import type { FC, ReactNode } from "react";

import { TooltipArrow } from "@/components/ui/tooltip-arrow";

interface TooltipBubbleProps {
  children: ReactNode;
  isRight: boolean;
  below: boolean;
  arrowLeft: string;
  arrowTransform: string;
}

/** Bulle par défaut de `Tooltip` : fond, flèche, texte sur une ligne. */
export const TooltipBubble: FC<TooltipBubbleProps> = ({
  children,
  isRight,
  below,
  arrowLeft,
  arrowTransform,
}) => (
  <>
    {/* z-0 : background complet (shadow + gradient) — couvre le body ET la flèche */}
    <div className="absolute inset-0 rounded-md bg-card shadow-btn-neutral z-0 after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none" />
    {/* z-0 : flèche — même UI que le background */}
    <TooltipArrow isRight={isRight} below={below} arrowLeft={arrowLeft} arrowTransform={arrowTransform} />
    {/* z-10 : contenu — juste bg-card pour clipping */}
    <div className="relative z-10 overflow-hidden inline-flex px-2.5 py-1.5 rounded-md bg-card text-xs text-default whitespace-nowrap after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none">
      {children}
    </div>
  </>
);
