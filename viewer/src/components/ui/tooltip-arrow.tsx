// Repris de RenderFlow : src/components/ui/feedback/tooltip-arrow.tsx (inchangé).
import type { FC } from "react";

interface TooltipArrowProps {
  isRight: boolean;
  /** Bulle sous le déclencheur : flèche sur le bord haut. */
  below?: boolean;
  /** Position horizontale de la flèche (côté haut uniquement). */
  arrowLeft: string;
  arrowTransform: string;
}

/** Flèche de la bulle (losange + masque qui la raccorde au corps). */
export const TooltipArrow: FC<TooltipArrowProps> = ({
  isRight,
  below = false,
  arrowLeft,
  arrowTransform,
}) => {
  // Flèche sur le bord haut (bulle dessous) ou bas (bulle dessus)
  const edge = below ? "top" : "bottom";
  return isRight ? (
    <>
      <div
        className="absolute w-2 h-2 bg-card shadow-btn-neutral z-0 after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none"
        style={{
          top: "50%",
          left: "-3.5px",
          transform: "translateY(-50%) rotate(45deg)",
        }}
      />
      <div
        className="absolute bg-card"
        style={{
          top: "50%",
          left: 0,
          transform: "translateY(-50%)",
          width: "5px",
          height: "18px",
          zIndex: 5,
        }}
      />
    </>
  ) : (
    <>
      <div
        className="absolute w-2 h-2 bg-card shadow-btn-neutral z-0 after:absolute after:inset-0 after:content-[''] after:bg-linear-to-b after:from-white/6 after:to-transparent after:pointer-events-none"
        style={{
          [edge]: "-3.5px",
          left: arrowLeft,
          transform: arrowTransform,
        }}
      />
      <div
        className="absolute bg-card"
        style={{
          [edge]: 0,
          left: arrowLeft,
          transform: "translateX(-50%)",
          width: "18px",
          height: "5px",
          zIndex: 5,
        }}
      />
    </>
  );
};
