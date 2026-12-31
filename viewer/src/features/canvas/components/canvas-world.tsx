import { memo, type FC } from "react";
import { useStale } from "@/components/stale/stale-context";
import { Shimmer } from "@/components/ui/shimmer";
import { StateIcon } from "@/components/state-icon/state-icon";
import { isWaiting } from "@/libs/stale";
import type { CanvasItem, CanvasLayout, CanvasSection, Rect } from "../libs/layout";
import {
  badgeSize,
  checkPlace,
  isLabelHidden,
  isShown,
  LABEL_HEIGHT,
  overlaps,
  shimmerBox,
  usesThumb,
  type Cull,
} from "../libs/view";
import styles from "../canvas.module.css";
import { CanvasItemBox } from "./canvas-item-box";

const hasPage = (it: CanvasItem, pages: ReadonlySet<string>) =>
  Boolean(it.file && it.pageId && pages.has(it.pageId));

type Props = {
  layout: CanvasLayout;
  cull: Cull;
  chosen: ReadonlySet<string>;
  hits: Set<string>;
  /** Case cochée ou décochée. */
  onToggle: (id: string) => void;
  onMeasure: (file: string, width: number, height: number) => void;
};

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

/**
 * Reflet des images en attente : un seul calque animé, découpé à leur forme. Un calque par image
 * ralentirait le canevas dès quelques centaines d'images.
 */
const WaitingShimmer: FC<{ items: Rect[]; cull: Cull }> = ({ items, cull }) => {
  const box = shimmerBox(cull);
  const shape = items
    .map((it) => `M${it.x - box.x} ${it.y - box.y}h${it.w}v${it.h}h${-it.w}z`)
    .join("");
  return (
    <Shimmer
      // Même niveau que la capture choisie (`.selected`), et après elle : elle a aussi le reflet.
      className="z-2"
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        clipPath: `path("${shape}")`,
        "--shimmer-period": `${box.period}px`,
      }}
    />
  );
};

/** Sections, captures et libellés proches de la vue, en coordonnées du monde (px CSS de capture). */
export const CanvasWorld = memo<Props>(function CanvasWorld({
  layout,
  cull,
  chosen,
  hits,
  onToggle,
  onMeasure,
}) {
  const { report, ids: stale, refreshing } = useStale();
  const waits = (it: CanvasItem) => isWaiting(it, refreshing, report?.launcher?.refresh);
  const waiting = layout.items.filter((it) => waits(it) && overlaps(it, cull));
  // Taille inconnue (ancien rapport) : montée partout, l'image doit se charger pour être mesurée.
  // Seule capture choisie : montée partout. Un groupe peut en avoir des milliers : silhouettes.
  const mounted = (it: CanvasItem) =>
    isShown(it, cull) || (!it.sized && it.file) || (chosen.size === 1 && chosen.has(it.id));
  const items = layout.items.filter(mounted);
  const far =
    chosen.size > 1
      ? layout.items
          .filter((it) => chosen.has(it.id) && !mounted(it) && overlaps(it, cull))
          .map((it) => `M${it.x} ${it.y}h${it.w}v${it.h}h${-it.w}z`)
          .join("")
      : "";
  const up = LABEL_HEIGHT / Math.min(cull.z, 1);
  const labels = layout.labels.filter(
    (l) =>
      l.w * cull.z >= MIN_LABEL &&
      !isLabelHidden(l.kind, cull.z) &&
      overlaps({ x: l.x, y: l.y - up, w: l.w, h: up }, cull),
  );
  return (
    <>
      {layout.sections
        .filter((s) => overlaps(s, cull))
        .map((s) => (
          <SectionFrame key={s.routeKey} section={s} />
        ))}
      {far && (
        <svg className={`${styles.shapes} ${styles.chosen}`} aria-hidden>
          <path d={far} />
        </svg>
      )}
      {items.map((item) => (
        <CanvasItemBox
          key={item.id}
          item={item}
          selected={chosen.has(item.id)}
          hit={hits.has(item.id)}
          waiting={waits(item)}
          badge={hasPage(item, stale) && !waits(item) ? badgeSize(item, cull.z) : null}
          check={checkPlace(item, cull.z)}
          small={usesThumb(item, cull.z, window.devicePixelRatio)}
          onToggle={onToggle}
          onMeasure={onMeasure}
        />
      ))}
      {waiting.length > 0 && <WaitingShimmer items={waiting} cull={cull} />}
      {labels.map((l) => (
        <div
          key={`${l.kind}|${l.x}|${l.y}`}
          className={`${styles.label} ${styles[l.kind]}`}
          style={{ left: l.x, top: l.y, ["--w" as string]: l.w }}
        >
          {l.state && <StateIcon state={l.state} className={styles.icon} />}
          {l.text}
          {l.detail && <span className={styles.detail}>{l.detail}</span>}
        </div>
      ))}
    </>
  );
});
