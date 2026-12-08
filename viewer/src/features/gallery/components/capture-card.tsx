import type { FC } from "react";
import { ImageOff } from "lucide-react";
import { STATUS } from "@core/report/status";
import { useCaptureMenu } from "@/components/capture-menu/capture-menu-context";
import { Badge } from "@/components/ui/badge";
import { pageContext } from "@/libs/capture-context";
import { imageUrl, isNarrow, type Item } from "../libs/items";
import { CaptureNotes } from "./capture-notes";

type Props = { item: Item; onOpen: (item: Item) => void };

export const CaptureCard: FC<Props> = ({ item, onOpen }) => {
  const meta = STATUS[item.state];
  const onContextMenu = useCaptureMenu(pageContext(item), `${item.route}  ·  ${item.locale} · ${item.viewport}`);
  return (
    <article className="group overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02] transition-colors hover:border-white/15">
      <button
        type="button"
        onClick={() => onOpen(item)}
        onContextMenu={onContextMenu}
        disabled={!item.file}
        aria-label={`Open ${item.routeKey} (${item.locale}, ${item.viewport})`}
        className="block aspect-[16/10] w-full overflow-hidden border-b border-white/[0.06] bg-neutral-900 enabled:cursor-zoom-in"
      >
        {item.file ? (
          // <img> et non next/image : les captures sont servies au runtime par `render-atlas view`,
          // leur taille est inconnue au build et l'export statique n'a pas d'optimiseur d'images.
          <img
            src={imageUrl(item.file)}
            alt=""
            loading="lazy"
            decoding="async"
            className={`size-full object-top transition-transform duration-300 group-hover:scale-[1.02] ${isNarrow(item) ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-2 text-xs text-neutral-500">
            <ImageOff className="size-5" aria-hidden />
            No screenshot
          </span>
        )}
      </button>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 truncate font-mono text-[13px] text-neutral-100" title={item.route}>
            {item.route}
          </h3>
          <Badge tone={meta.tone}>{meta.badge}</Badge>
        </div>
        <p className="text-xs text-neutral-500 tabular-nums">
          {item.locale} · {item.viewport} · {(item.ms / 1000).toFixed(1)} s
        </p>
        <CaptureNotes item={item} />
      </div>
    </article>
  );
};
