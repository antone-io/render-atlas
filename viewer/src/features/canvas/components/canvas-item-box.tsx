import { memo, useState } from "react";
import { StaleBadge } from "@/components/stale/stale-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { shotUrl } from "@/libs/report-source";
import { imageKey, type CanvasItem } from "../libs/layout";
import type { BadgeSize, CheckPlace } from "../libs/view";
import styles from "../canvas.module.css";

type Props = {
  item: CanvasItem;
  selected: boolean;
  hit: boolean;
  /** Badge « Outdated » ou « Refreshing » ; null : à jour, ou image trop petite à l'écran. */
  badge: BadgeSize | null;
  /** Place de la case à cocher ; null : image trop petite à l'écran. */
  check: CheckPlace | null;
  onToggle: (id: string) => void;
  /** `key` : `imageKey` de la capture. */
  onMeasure: (key: string, width: number, height: number) => void;
};

/** Une capture posée dans le monde. Sans taille connue, l'image se mesure en chargeant. */
export const CanvasItemBox = memo<Props>(function CanvasItemBox({
  item,
  selected,
  hit,
  badge,
  check,
  onToggle,
  onMeasure,
}) {
  // Case montée au survol seulement : le canevas a des milliers de captures.
  const [hovered, setHovered] = useState(false);
  const className = [styles.item, styles[item.kind], selected && styles.selected, hit && styles.hit]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={className}
      style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      {item.file ? (
        // <img> et non next/image : fichier servi au runtime par le serveur du rapport.
        <img
          src={shotUrl(item.file, item.capturedAt)}
          alt=""
          draggable={false}
          decoding="async"
          // Taille inconnue : chargée tout de suite, sinon la disposition bouge pendant la lecture.
          loading={item.sized ? "lazy" : "eager"}
          onLoad={
            item.sized
              ? undefined
              : (event) => {
                  const img = event.currentTarget;
                  if (item.file && img.naturalWidth)
                    onMeasure(
                      imageKey(item.file, item.capturedAt),
                      img.naturalWidth,
                      img.naturalHeight,
                    );
                }
          }
        />
      ) : (
        <span className={styles.placeholder}>{item.placeholder}</span>
      )}
      {check && (hovered || selected) && (
        <span
          className={`${styles.check} ${check === "corner" ? styles.corner : ""}`}
          data-canvas-action
          // Pas de focus à la souris : Espace doit encore déplacer le canevas après un clic.
          onMouseDown={(event) => event.preventDefault()}
        >
          <Checkbox
            className="px-1 pt-0.5 pb-1"
            checked={selected}
            onChange={() => onToggle(item.id)}
            aria-label={`Select ${item.title}`}
          />
        </span>
      )}
      {badge && (
        <span className={`${styles.badge} ${badge === "icon" ? styles.corner : ""}`}>
          <StaleBadge id={item.pageId} file={item.file} compact={badge === "icon"} />
        </span>
      )}
    </div>
  );
});
