"use client";

import { useEffect, type FC } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { Button } from "@/components/ui/button";
import Modal from "@/components/ui/modal";
import { ModalBody } from "@/components/ui/modal-body";
import { pageContext } from "@/libs/capture-context";
import { imageUrl, type Item } from "../libs/items";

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
  const notes = [...(item.warnings ?? []), ...(item.error ? [item.error] : [])].join(" · ");
  const title = `${item.route}  ·  ${item.locale} · ${item.viewport}`;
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
        <>
          <span
            className={`mr-auto min-w-0 flex-1 truncate text-xs ${item.state === "redirect" ? "text-blue-400" : "text-warning"}`}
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
            src={imageUrl(item.file)}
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
