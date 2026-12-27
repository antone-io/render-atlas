import type { CSSProperties, FC } from "react";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { shotUrl } from "@/libs/report-source";
import type { Row, Shot } from "../libs/rows";

type Props = { shot: Shot; frame: Row["frame"]; onOpen: () => void };

/** Capture d'une ligne : nom de l'étape, puis l'image à sa taille CSS dans un cadre égalisé. */
export const ScenarioShot: FC<Props> = ({ shot, frame, onOpen }) => {
  const onContextMenu = useCaptureMenu(
    shot.context,
    `${shot.context.scenario} · ${shot.name}`,
    shot.pageId,
  );
  return (
    <figure className="flex max-w-full min-w-0 flex-col items-start gap-1">
      <figcaption className="font-mono text-2xs text-fg-faint">{shot.name}</figcaption>
      <button
        type="button"
        onClick={onOpen}
        onContextMenu={onContextMenu}
        aria-label={`Open ${shot.name}`}
        // Cadre = plus grande capture de la ligne + p-1 de chaque côté : captures alignées.
        // Hauteur égalisée en écran large seulement : en étroit l'image rétrécit, le cadre doit suivre.
        style={
          frame
            ? ({
                minWidth: `min(${frame.width + 8}px, 100%)`,
                "--frame-h": `${frame.height + 8}px`,
              } as CSSProperties)
            : undefined
        }
        className="grid max-w-full cursor-zoom-in place-items-center rounded-lg border border-hairline bg-card-frame p-1 outline-none transition-colors duration-[120ms] ease-out hover:border-white/14 focus-visible:shadow-focus-ring md:min-h-(--frame-h)"
      >
        {/* <img> et non next/image : fichier servi au runtime par `render-atlas view`. */}
        <img
          src={shotUrl(shot.file, shot.capturedAt)}
          alt=""
          loading="lazy"
          decoding="async"
          width={shot.size?.shownWidth}
          height={shot.size?.shownHeight}
          style={shot.size ? undefined : { maxWidth: 410 }}
          className="block h-auto max-w-full"
        />
      </button>
    </figure>
  );
};
