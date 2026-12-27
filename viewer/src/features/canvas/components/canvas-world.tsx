import { memo } from "react";
import { useStale } from "@/components/stale/stale-context";
import type { CanvasItem, CanvasLayout, CanvasSection } from "../libs/layout";
import { badgeSize, isShown, overlaps, type Cull } from "../libs/view";
import styles from "../canvas.module.css";
import { CanvasItemBox } from "./canvas-item-box";

const hasPage = (it: CanvasItem, pages: ReadonlySet<string>) =>
  Boolean(it.file && it.pageId && pages.has(it.pageId));

type Props = {
  layout: CanvasLayout;
  cull: Cull;
  selectedId: string | null;
  hits: Set<string>;
  onMeasure: (file: string, width: number, height: number) => void;
};

/** Place gardée au-dessus d'un libellé, en px d'écran : il monte depuis son point d'ancrage. */
const LABEL_HEIGHT = 30;
/** Largeur d'écran sous laquelle un libellé ne montrerait que des points de suspension. */
const MIN_LABEL = 28;

const outline = (s: CanvasSection, page: boolean) =>
  s.items
    .filter((it) => (it.kind === "page") === page)
    .map((it) => `M${it.x - s.x} ${it.y - s.y}h${it.w}v${it.h}h${-it.w}z`)
    .join("");

/** Cadre d'une route, avec la silhouette de ses captures en deux tracés (pages, puis le reste). */
const SectionFrame = memo<{ section: CanvasSection }>(function SectionFrame({ section: s }) {
  return (
    <div className={styles.section} style={{ left: s.x, top: s.y, width: s.w, height: s.h }}>
      <svg className={styles.shapes} viewBox={`0 0 ${s.w} ${s.h}`} aria-hidden>
        <path d={outline(s, false)} />
        <path className={styles.pages} d={outline(s, true)} />
      </svg>
    </div>
  );
});

/** Sections, captures et libellés proches de la vue, en coordonnées du monde (px CSS de capture). */
export const CanvasWorld = memo<Props>(function CanvasWorld({
  layout,
  cull,
  selectedId,
  hits,
  onMeasure,
}) {
  const { ids: stale, refreshing } = useStale();
  // Taille inconnue (ancien rapport) : montée partout, l'image doit se charger pour être mesurée.
  const items = layout.items.filter(
    (it) => isShown(it, cull) || (!it.sized && it.file) || it.id === selectedId,
  );
  const up = LABEL_HEIGHT / Math.min(cull.z, 1);
  const labels = layout.labels.filter(
    (l) => l.w * cull.z >= MIN_LABEL && overlaps({ x: l.x, y: l.y - up, w: l.w, h: up }, cull),
  );
  return (
    <>
      {layout.sections
        .filter((s) => overlaps(s, cull))
        .map((s) => (
          <SectionFrame key={s.routeKey} section={s} />
        ))}
      {items.map((item) => (
        <CanvasItemBox
          key={item.id}
          item={item}
          selected={item.id === selectedId}
          hit={hits.has(item.id)}
          badge={hasPage(item, stale) || hasPage(item, refreshing) ? badgeSize(item, cull.z) : null}
          onMeasure={onMeasure}
        />
      ))}
      {labels.map((l) => (
        <div
          key={`${l.kind}|${l.x}|${l.y}`}
          className={`${styles.label} ${styles[l.kind]}`}
          style={{ left: l.x, top: l.y, ["--w" as string]: l.w }}
        >
          {l.text}
        </div>
      ))}
    </>
  );
});
