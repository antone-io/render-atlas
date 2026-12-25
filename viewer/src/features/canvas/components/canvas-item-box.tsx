import { memo } from "react";
import { reportUrl } from "@/libs/report-source";
import type { CanvasItem } from "../libs/layout";
import styles from "../canvas.module.css";

type Props = {
  item: CanvasItem;
  index: number;
  selected: boolean;
  hit: boolean;
  onMeasure: (file: string, width: number, height: number) => void;
};

/** Une capture posée dans le monde. Sans taille connue, l'image se mesure en chargeant. */
export const CanvasItemBox = memo<Props>(function CanvasItemBox({
  item,
  index,
  selected,
  hit,
  onMeasure,
}) {
  const className = [styles.item, styles[item.kind], selected && styles.selected, hit && styles.hit]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      data-i={index}
      className={className}
      style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
    >
      {item.file ? (
        // <img> et non next/image : fichier servi au runtime par le serveur du rapport.
        <img
          src={reportUrl(item.file)}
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
                    onMeasure(item.file, img.naturalWidth, img.naturalHeight);
                }
          }
        />
      ) : (
        <span className={styles.placeholder}>{item.placeholder}</span>
      )}
    </div>
  );
});
