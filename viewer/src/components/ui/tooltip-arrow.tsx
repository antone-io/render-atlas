// Repris de RenderFlow : src/components/ui/feedback/tooltip-arrow.tsx (couleurs de Coolify : `raised`).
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
        className="absolute z-0 h-2 w-2 bg-raised shadow-[0_0_0_1px_rgb(255_255_255/0.1)]"
        style={{
          top: "50%",
          left: "-3.5px",
          transform: "translateY(-50%) rotate(45deg)",
        }}
      />
      <div
        className="absolute bg-raised"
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
        className="absolute z-0 h-2 w-2 bg-raised shadow-[0_0_0_1px_rgb(255_255_255/0.1)]"
        style={{
          [edge]: "-3.5px",
          left: arrowLeft,
          transform: arrowTransform,
        }}
      />
      <div
        className="absolute bg-raised"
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
