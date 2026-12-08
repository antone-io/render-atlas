"use client";

import { useEffect, useState, type FC } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { Button } from "@/components/ui/button";
import Modal from "@/components/ui/modal";
import { ModalBody } from "@/components/ui/modal-body";
import { imageUrl } from "../libs/image-url";
import { viewerWidth, type Shot } from "../libs/states";

type Props = {
  shot: Shot;
  position: string;
  scale: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
};

/**
 * Visionneuse d'un état : `Modal variant="form"` de RenderFlow, comme la galerie HTML d'origine
 * (scripts/screenshot-states-gallery.mjs, `viewer()`). Pied seulement s'il y a une note.
 */
export const StateViewer: FC<Props> = ({ shot, position, scale, onPrev, onNext, onClose }) => {
  const [natural, setNatural] = useState<number | null>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") onPrev();
      else if (event.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext]);
  const onContextMenu = useCaptureMenu(shot.context, shot.title);

  const width = shot.width ?? natural;
  return (
    <Modal
      isOpen
      onClose={onClose}
      variant="form"
      maxWidth="7xl"
      scroll
      customBody
      className="h-full"
      title={shot.title}
      headerActions={
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-tertiary tabular-nums">{position}</span>
          <Button
            iconOnly
            variant="subtle"
            size="sm"
            radius="md"
            icon={<ArrowLeft />}
            tooltip="Previous (←)"
            onClick={onPrev}
          />
          <Button
            iconOnly
            variant="subtle"
            size="sm"
            radius="md"
            icon={<ArrowRight />}
            tooltip="Next (→)"
            onClick={onNext}
          />
        </div>
      }
      footer={
        shot.note ? (
          <span className="mr-auto min-w-0 flex-1 truncate text-xs text-warning" title={shot.note}>
            {shot.note}
          </span>
        ) : undefined
      }
    >
      <ModalBody scroll flush>
        <div className="grid min-h-full place-items-center p-6">
          {/* Petite capture agrandie 2× pour voir anneaux et ombres. Jamais déformée. */}
          <img
            key={shot.id}
            src={imageUrl(shot.file)}
            alt={shot.title}
            onLoad={(event) => !shot.width && setNatural(event.currentTarget.naturalWidth / scale)}
            onContextMenu={onContextMenu}
            style={width ? { width: viewerWidth(width) } : undefined}
            className="block h-auto max-w-full"
          />
        </div>
      </ModalBody>
    </Modal>
  );
};
