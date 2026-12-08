import { useState, type FC } from "react";
import type { StateKey, StateShot } from "@core/report/states-types";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import type { CaptureContext } from "@/libs/capture-context";
import { imageUrl } from "../libs/image-url";
import { fitCell, STATE_LABELS } from "../libs/states";

type Props = {
  state: StateKey;
  shot: StateShot;
  /** Taille commune des cadres du groupe dans la ligne. */
  frame?: { width: number; height: number };
  /** Densité de la capture : taille CSS d'une image sans `width` (vieux rapport). */
  scale: number;
  /** Texte de « Copy context » et nom du menu (clic droit). */
  context: CaptureContext;
  title: string;
  onOpen: () => void;
};

export const StateCell: FC<Props> = ({ state, shot, frame, scale, context, title, onOpen }) => {
  const onContextMenu = useCaptureMenu(context, title);
  const [loaded, setLoaded] = useState<{ width: number; height: number } | null>(null);
  const label = (
    <span className="text-[11px] text-neutral-500">
      {STATE_LABELS[state]}
      {shot.note && shot.file ? <span className="text-amber-200/70"> · {shot.note}</span> : null}
    </span>
  );
  if (!shot.file) {
    return (
      <div className="flex flex-col items-start gap-1">
        {label}
        <div className="max-w-40 rounded-md border border-dashed border-white/10 px-2.5 py-2 text-[11px] text-neutral-500">
          {shot.same ? "No visual change" : shot.note || "Not captured"}
        </div>
      </div>
    );
  }
  // Taille CSS de la capture (pixels du PNG / densité) : jamais agrandie ni déformée, réduite si trop grande.
  const css = shot.width && shot.height ? { width: shot.width, height: shot.height } : loaded;
  const size = css && fitCell(css);
  return (
    <div className="flex flex-col items-start gap-1">
      {label}
      <button
        type="button"
        onClick={onOpen}
        onContextMenu={onContextMenu}
        aria-label={`${STATE_LABELS[state]}: enlarge`}
        style={frame ? { minWidth: frame.width + 10, minHeight: frame.height + 10 } : undefined}
        className="grid cursor-zoom-in place-items-center rounded-md border border-white/[0.08] bg-[repeating-conic-gradient(#ffffff08_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] p-1 transition-colors hover:border-white/25"
      >
        {/* <img> et non next/image : fichier servi au runtime par `render-atlas view`. */}
        <img
          src={imageUrl(shot.file)}
          alt=""
          loading="lazy"
          decoding="async"
          width={size?.width}
          height={size?.height}
          style={size ? { width: size.width, height: size.height } : undefined}
          onLoad={(event) => {
            if (shot.width) return;
            const img = event.currentTarget;
            setLoaded({ width: img.naturalWidth / scale, height: img.naturalHeight / scale });
          }}
          className="block max-w-none"
        />
      </button>
    </div>
  );
};
