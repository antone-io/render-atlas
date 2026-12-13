"use client";

import { useEffect, type FC } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { TONE_TEXT } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import Modal from "@/components/ui/modal";
import { ModalBody } from "@/components/ui/modal-body";
import { STATUS } from "@core/report/status";
import { pageContext } from "@/libs/capture-context";
import { reportUrl } from "@/libs/report-source";
import { captureNotes, personaPrefix, type Item } from "../libs/items";

type Props = {
  item: Item;
  position: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
};

/**
 * Visionneuse d'une capture : `Modal variant="form"` de RenderFlow, comme les galeries HTML
 * d'origine (scripts/screenshot-gallery.mjs, `viewer()`). Échap ferme (Dialog), flèches : voisines.
 */
export const CaptureViewer: FC<Props> = ({ item, position, onPrev, onNext, onClose }) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") onPrev();
      else if (event.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext]);

  const size = item.width && item.height ? { width: item.width, height: item.height } : undefined;
  const notes = captureNotes(item).join(" · ");
  const title = `${item.route}  ·  ${personaPrefix(item)}${item.locale} · ${item.viewport}`;
  const onContextMenu = useCaptureMenu(pageContext(item), title);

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
          <span className="mr-1 text-2xs text-fg-faint tabular-nums">{position}</span>
          <IconButton
            variant="subtle"
            size="sm"
            radius="md"
            icon={<ArrowLeft />}
            label="Previous (←)"
            onClick={onPrev}
          />
          <IconButton
            variant="subtle"
            size="sm"
            radius="md"
            icon={<ArrowRight />}
            label="Next (→)"
            onClick={onNext}
          />
        </div>
      }
      footer={
        <>
          <span
            className={`mr-auto min-w-0 flex-1 truncate text-xs ${TONE_TEXT[STATUS[item.state].tone]}`}
            title={notes || undefined}
          >
            {notes}
          </span>
          <Button
            variant="subtle"
            size="sm"
            href={item.url}
            target="_blank"
            rel="noopener"
            icon={<ExternalLink />}
          >
            Open page
          </Button>
        </>
      }
    >
      <ModalBody scroll flush>
        {item.file && (
          // <img> et non next/image : fichier servi au runtime, taille connue seulement par summary.json.
          // Taille CSS de la capture (pixels / densité) : jamais agrandie ni déformée.
          <img
            key={item.id}
            src={reportUrl(item.file)}
            alt={`${item.routeKey} (${item.locale}, ${item.viewport})`}
            width={size?.width}
            height={size?.height}
            onContextMenu={onContextMenu}
            className="mx-auto block h-auto max-w-full"
          />
        )}
      </ModalBody>
    </Modal>
  );
};
