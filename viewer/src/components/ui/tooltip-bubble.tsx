"use client";

// Repris de RenderFlow : src/components/ui/feedback/tooltip-bubble.tsx, restylé façon Coolify
// (`auth-tooltip`) : surface `raised` opaque, bord blanc 10 %, arrondi 8 px.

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
    <div className="absolute inset-0 z-0 rounded-lg bg-raised shadow-[0_0_0_1px_rgb(255_255_255/0.1),var(--shadow-dropdown)]" />
    {/* z-0 : flèche — même UI que le background */}
    <TooltipArrow
      isRight={isRight}
      below={below}
      arrowLeft={arrowLeft}
      arrowTransform={arrowTransform}
    />
    {/* z-10 : contenu — juste bg-card pour clipping */}
    <div className="relative z-10 inline-flex overflow-hidden rounded-lg bg-raised px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-fg">
      {children}
    </div>
  </>
);
