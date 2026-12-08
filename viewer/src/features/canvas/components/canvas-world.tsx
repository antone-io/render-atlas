import { memo } from "react";
import type { CanvasLayout } from "../libs/layout";
import styles from "../canvas.module.css";
import { CanvasItemBox } from "./canvas-item-box";

type Props = {
  layout: CanvasLayout;
  selected: number;
  hits: Set<number>;
  onMeasure: (file: string, width: number, height: number) => void;
};

/** Sections, captures et libellés du monde, en coordonnées du monde (px CSS de capture). */
export const CanvasWorld = memo<Props>(function CanvasWorld({ layout, selected, hits, onMeasure }) {
  return (
    <>
      {layout.sections.map((s) => (
        <div
          key={s.route}
          className={styles.section}
          style={{ left: s.x, top: s.y, width: s.w, height: s.h }}
        />
      ))}
      {layout.items.map((item, i) => (
        <CanvasItemBox
          key={i}
          item={item}
          index={i}
          selected={i === selected}
          hit={hits.has(i)}
          onMeasure={onMeasure}
        />
      ))}
      {layout.labels.map((l, i) => (
        <div
          key={i}
          className={`${styles.label} ${styles[l.kind]}`}
          style={{ left: l.x, top: l.y, ["--w" as string]: l.w }}
        >
          {l.text}
        </div>
      ))}
    </>
  );
});
