import { useState, type FC } from "react";
import type { StateKey, StateShot } from "@core/report/states-types";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { StateIcon } from "@/components/state-icon/state-icon";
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
  /** Page à refaire pour cette image. */
  pageId: string;
  onOpen: () => void;
};

export const StateCell: FC<Props> = ({
  state,
  shot,
  frame,
  scale,
  context,
  title,
  pageId,
  onOpen,
}) => {
  const onContextMenu = useCaptureMenu(context, title, pageId);
  const [loaded, setLoaded] = useState<{ width: number; height: number } | null>(null);
  const label = (
    <span className="flex items-center gap-1.5 text-2xs text-fg-dim">
      <StateIcon state={state} className="size-3 shrink-0" />
      {STATE_LABELS[state]}
      {shot.note && shot.file ? <span className="text-warning"> · {shot.note}</span> : null}
    </span>
  );
  if (!shot.file) {
    return (
      <div className="flex flex-col items-start gap-1">
        {label}
        <div className="max-w-40 rounded-md border border-hairline bg-white/4 px-2.5 py-2 text-2xs text-fg-faint">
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
        className="grid cursor-zoom-in place-items-center rounded-md border border-hairline bg-[repeating-conic-gradient(#ffffff08_0%_25%,transparent_0%_50%)] bg-size-[16px_16px] p-1 outline-none transition-colors duration-[120ms] ease-out hover:border-white/25 focus-visible:shadow-focus-ring"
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
