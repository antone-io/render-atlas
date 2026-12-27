import { memo } from "react";
import { StaleBadge } from "@/components/stale/stale-badge";
import { shotUrl } from "@/libs/report-source";
import { imageKey, type CanvasItem } from "../libs/layout";
import type { BadgeSize } from "../libs/view";
import styles from "../canvas.module.css";

type Props = {
  item: CanvasItem;
  selected: boolean;
  hit: boolean;
  /** Badge « Outdated » ou « Refreshing » ; null : à jour, ou image trop petite à l'écran. */
  badge: BadgeSize | null;
  /** `key` : `imageKey` de la capture. */
  onMeasure: (key: string, width: number, height: number) => void;
};

/** Une capture posée dans le monde. Sans taille connue, l'image se mesure en chargeant. */
export const CanvasItemBox = memo<Props>(function CanvasItemBox({
  item,
  selected,
  hit,
  badge,
  onMeasure,
}) {
  const className = [styles.item, styles[item.kind], selected && styles.selected, hit && styles.hit]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} style={{ left: item.x, top: item.y, width: item.w, height: item.h }}>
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
      {badge && (
        <span className={`${styles.badge} ${badge === "icon" ? styles.corner : ""}`}>
          <StaleBadge id={item.pageId} compact={badge === "icon"} />
        </span>
      )}
    </div>
  );
});
