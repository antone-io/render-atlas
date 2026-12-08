"use client";

import { useEffect, useState, type FC, type Ref } from "react";
import { Copy, CornerUpRight, ExternalLink, Image as ImageIcon, Scan, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fileUrl, sizeText, type CanvasItem } from "../libs/layout";

type Props = {
  ref?: Ref<HTMLDivElement>;
  item: CanvasItem;
  density: number;
  onClose: () => void;
  onFit: () => void;
  /** Rangée « Also here » : sélectionner et cadrer la capture d'origine. */
  onOrigin?: () => void;
};

const action =
  "inline-flex h-7 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-white";

/** Panneau de la capture sélectionnée : détails, liens, copie du chemin, cadrage. */
export const SelectionPanel: FC<Props> = ({ ref, item, density, onClose, onFit, onOrigin }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  const kind = item.info.find((r) => r[0] === "Type")?.[1] ?? item.kind;
  const rows: [string, string][] = [
    ...item.info.filter((r) => r[0] !== "Type"),
    ["Size", sizeText(item, density)],
  ];
  if (item.file) rows.push(["File", item.file]);

  const copy = async () => {
    if (!item.file) return;
    try {
      await navigator.clipboard.writeText(item.file);
      setCopied(true);
    } catch {
      // Presse-papiers refusé (contexte non sûr) : rien à copier, le chemin reste lisible.
    }
  };

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute top-4 right-4 bottom-52 z-20 flex w-84 flex-col"
    >
      <section className="pointer-events-auto flex max-h-full min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-white/10 bg-neutral-900/95 p-4 shadow-2xl backdrop-blur">
        <div className="flex items-start gap-2">
          <h2
            className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-100"
            title={item.title}
          >
            {item.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Clear selection (Esc)"
            title="Clear selection (Esc)"
            className="-m-1 inline-flex size-7 items-center justify-center rounded-md text-neutral-400 hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral">{kind}</Badge>
          {item.failed && <Badge tone="danger">Failed</Badge>}
        </div>
        <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
          {rows.map(([dt, dd], i) => (
            <div key={i} className="contents">
              <dt className="text-neutral-500">{dt}</dt>
              <dd className="min-w-0 text-neutral-200 [overflow-wrap:anywhere]">{dd}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          {item.file && (
            <button type="button" className={action} onClick={copy}>
              <Copy className="size-3.5" />
              {copied ? "Copied" : "Copy path"}
            </button>
          )}
          {item.file && (
            <a
              className={action}
              href={fileUrl(item.file)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ImageIcon className="size-3.5" />
              Open image
            </a>
          )}
          {item.url && (
            <a className={action} href={item.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" />
              Open page
            </a>
          )}
          <button type="button" className={action} onClick={onFit} title="Fit selection (Shift+2)">
            <Scan className="size-3.5" />
            Fit
          </button>
          {onOrigin && (
            <button
              type="button"
              className={action}
              onClick={onOrigin}
              title="Go to the original capture (double-click)"
            >
              <CornerUpRight className="size-3.5" />
              Go to original
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
