import type { FC } from "react";
import { ImageOff } from "lucide-react";
import { STATUS } from "@core/report/status";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { StaleBadge } from "@/components/stale/stale-badge";
import { useStale } from "@/components/stale/stale-context";
import { MockedBadge } from "@/components/ui/mocked-badge";
import { Tile } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";
import { StatusBadge } from "@/components/ui/status-badge";
import { pageContext } from "@/libs/capture-context";
import { shotUrl } from "@/libs/report-source";
import { isWaiting } from "@/libs/stale";
import { isNarrow, personaPrefix, type Item } from "../libs/items";
import { CaptureNotes } from "./capture-notes";

type Props = { item: Item; onOpen: (item: Item) => void };

export const CaptureCard: FC<Props> = ({ item, onOpen }) => {
  const meta = STATUS[item.state];
  const { report, refreshing } = useStale();
  const onContextMenu = useCaptureMenu(
    pageContext(item),
    `${item.route}  ·  ${personaPrefix(item)}${item.locale} · ${item.viewport}`,
    item.pageId,
  );
  return (
    // clip : l'image suit l'arrondi. Le menu clic droit est rendu hors de la tuile.
    <Tile clip hover>
      <button
        type="button"
        onClick={() => onOpen(item)}
        onContextMenu={onContextMenu}
        disabled={!item.file}
        aria-label={`Open ${item.routeKey} (${item.locale}, ${item.viewport})`}
        className="relative block aspect-[16/10] w-full overflow-hidden border-b border-divider bg-card outline-none focus-visible:shadow-focus-ring enabled:cursor-zoom-in"
      >
        {item.file ? (
          // <img> et non next/image : les captures sont servies au runtime par `render-atlas view`,
          // leur taille est inconnue au build et l'export statique n'a pas d'optimiseur d'images.
          <img
            src={shotUrl(item.file, item.capturedAt)}
            alt=""
            loading="lazy"
            decoding="async"
            className={`size-full object-top transition-transform duration-300 group-hover:scale-[1.02] ${isNarrow(item) ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-2 text-2xs text-fg-faint">
            <ImageOff className="size-5" aria-hidden />
            No screenshot
          </span>
        )}
        {isWaiting(item, refreshing, report?.launcher?.refresh) && <Shimmer className="inset-0" />}
      </button>
      <div className="space-y-1.5 p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate font-mono text-ui font-medium text-fg" title={item.route}>
            {item.route}
          </h3>
          <span className="flex shrink-0 items-center gap-2">
            <StaleBadge id={item.pageId} />
            <MockedBadge mocks={item.mocks} />
            <StatusBadge tone={meta.tone} className="text-2xs text-fg-dim">
              {meta.badge}
            </StatusBadge>
          </span>
        </div>
        <p className="text-2xs text-fg-faint tabular-nums">
          {personaPrefix(item)}
          {item.locale} · {item.viewport} · {(item.ms / 1000).toFixed(1)} s
        </p>
        <CaptureNotes item={item} />
      </div>
    </Tile>
  );
};
