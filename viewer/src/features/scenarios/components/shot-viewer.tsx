"use client";

import { useEffect, type FC } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { Button } from "@/components/ui/button";
import Modal from "@/components/ui/modal";
import { ModalBody } from "@/components/ui/modal-body";
import { imageUrl, type Row, type Shot } from "../libs/rows";

export type ViewerShot = { row: Row; shot: Shot };

type Props = {
  current: ViewerShot;
  position: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
};

/**
 * Visionneuse d'une étape : `Modal variant="form"` de RenderFlow, comme la galerie HTML d'origine
 * (scripts/screenshot-scenarios-gallery.mjs, `viewer()`). Capture entière : taille CSS, réduite
 * pour tenir dans le puits, jamais agrandie ni déformée.
 */
export const ShotViewer: FC<Props> = ({ current, position, onPrev, onNext, onClose }) => {
  const { row, shot } = current;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") onPrev();
      else if (event.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext]);

  const title = `${row.title}  ·  ${row.locale} · ${row.viewport}`;
  const onContextMenu = useCaptureMenu(shot.context, title);

  return (
    <Modal
      isOpen
      onClose={onClose}
      variant="form"
      maxWidth="7xl"
      scroll
      customBody
      className="h-full"
      title={title}
      headerActions={
        <div className="flex items-center gap-1">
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
        <>
          <span className="mr-auto min-w-0 flex-1 truncate text-xs text-tertiary">
            {shot.name} · {position}
          </span>
          {row.url && (
            <Button
              variant="subtle"
              size="sm"
              href={row.url}
              target="_blank"
              rel="noopener"
              icon={<ExternalLink />}
            >
              Open page
            </Button>
          )}
        </>
      }
    >
      <ModalBody scroll flush>
        <div className="grid h-full place-items-center p-6">
          {/* max-w/max-h : la capture tient dans le puits ; width/height : jamais au-delà de sa taille CSS. */}
          <img
            key={shot.file}
            src={imageUrl(shot.file)}
            alt={`${row.title}: ${shot.name}`}
            width={shot.size?.width}
            height={shot.size?.height}
            onContextMenu={onContextMenu}
            className="block h-auto max-h-full max-w-full object-contain"
          />
        </div>
      </ModalBody>
    </Modal>
  );
};
