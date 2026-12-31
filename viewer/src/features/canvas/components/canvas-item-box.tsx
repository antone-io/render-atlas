import { memo, useState } from "react";
import { StaleBadge } from "@/components/stale/stale-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { shotUrl } from "@/libs/report-source";
import { imageKey, type CanvasItem } from "../libs/layout";
import type { BadgeSize, CheckPlace } from "../libs/view";
import styles from "../canvas.module.css";
import { ShotImage } from "./shot-image";

type Props = {
  item: CanvasItem;
  selected: boolean;
  hit: boolean;
  /** Attend sa nouvelle image. Le reflet est dessiné par `CanvasWorld`, ici son texte seulement. */
  waiting: boolean;
  /** Badge « Outdated » ; null : à jour, en attente, ou image trop petite à l'écran. */
  badge: BadgeSize | null;
  /** Place de la case à cocher ; null : image trop petite à l'écran. */
  check: CheckPlace | null;
  /** Vue de loin : sa vignette suffit. */
  small: boolean;
  onToggle: (id: string) => void;
  /** `key` : `imageKey` de la capture. */
  onMeasure: (key: string, width: number, height: number) => void;
};

/** Une capture posée dans le monde. Sans taille connue, l'image se mesure en chargeant. */
export const CanvasItemBox = memo<Props>(function CanvasItemBox({
  item,
  selected,
  hit,
  waiting,
  badge,
  check,
  small,
  onToggle,
  onMeasure,
}) {
  // Case montée au survol seulement : le canevas a des milliers de captures.
  const [hovered, setHovered] = useState(false);
  // Gardé une fois la taille connue : changer d'élément ferait disparaître l'image un instant.
  const [measures] = useState(!item.sized);
  const className = [styles.item, styles[item.kind], selected && styles.selected, hit && styles.hit]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={className}
      style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
      title={waiting ? "Refreshing: capturing this page again…" : undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      {item.file && !measures ? (
        <ShotImage url={shotUrl(item.file, item.capturedAt)} width={item.w} small={small} />
      ) : item.file ? (
        <img
          src={shotUrl(item.file, item.capturedAt)}
          alt=""
          draggable={false}
          decoding="async"
          // Taille inconnue : chargée tout de suite, sinon la disposition bouge pendant la lecture.
          loading="eager"
          onLoad={(event) => {
            const img = event.currentTarget;
            if (item.file && img.naturalWidth)
              onMeasure(imageKey(item.file, item.capturedAt), img.naturalWidth, img.naturalHeight);
          }}
        />
      ) : (
        <span className={styles.placeholder}>{item.placeholder}</span>
      )}
      {waiting && <span className="sr-only">Refreshing {item.title}</span>}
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
