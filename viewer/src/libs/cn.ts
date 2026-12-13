// Repris de RenderFlow : src/lib/utils/app/cn.ts.
// tailwind-merge ne connaît pas les jetons ajoutés dans globals.css (@theme) : sans cette liste,
// `text-ui` serait lu comme une couleur et effacerait `text-fg` (ou l'inverse).
import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["2xs", "ui"],
      radius: ["menu"],
      shadow: [
        "depth",
        "depth-hover",
        "depth-brand",
        "depth-brand-hover",
        "dropdown",
        "modal",
        "well",
        "focus-ring",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
