"use client";

import type { FC, ReactNode, Ref } from "react";
import { CornerUpRight, ExternalLink, Image as ImageIcon, RefreshCw, Scan, X } from "lucide-react";
import { StaleBadge } from "@/components/stale/stale-badge";
import { useStale } from "@/components/stale/stale-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/libs/cn";
import { FLOATING_PANEL_CLASS } from "@/libs/menu";
import { reportUrl } from "@/libs/report-source";
import { codeText } from "@/libs/stale";
import { sizeText, type CanvasItem } from "../libs/layout";

type ShellProps = {
  ref?: Ref<HTMLDivElement>;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** Cadre du panneau en haut à droite : une capture, ou un groupe. */
export const PanelShell: FC<ShellProps> = ({ ref, title, onClose, children }) => (
  <div
    ref={ref}
    className="pointer-events-none absolute top-4 right-4 bottom-52 z-20 flex w-84 flex-col"
  >
    <section
      className={cn(
        FLOATING_PANEL_CLASS,
        "pointer-events-auto flex max-h-full min-h-0 flex-col gap-3 overflow-y-auto p-4",
      )}
    >
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 truncate text-ui font-semibold text-fg" title={title}>
          {title}
        </h2>
        <IconButton
          size="sm"
          className="-m-1"
          icon={<X />}
          label="Clear selection (Esc)"
          onClick={onClose}
        />
      </div>
      {children}
    </section>
  </div>
);

type Props = {
  ref?: Ref<HTMLDivElement>;
  item: CanvasItem;
  density: number;
  onClose: () => void;
  onFit: () => void;
  /** Rangée « Also here » : sélectionner et cadrer la capture d'origine. */
  onOrigin?: () => void;
};

/** Panneau de la capture sélectionnée : détails, liens, copie du chemin, cadrage. */
export const SelectionPanel: FC<Props> = ({ ref, item, density, onClose, onFit, onOrigin }) => {
  const { report, canRefresh, busy, refresh } = useStale();
  const { pageId } = item;
  const code = codeText(report, pageId);
  const kind = item.info.find((r) => r[0] === "Type")?.[1] ?? item.kind;
  const rows: [string, string][] = [
    ...item.info.filter((r) => r[0] !== "Type"),
    ["Size", sizeText(item, density)],
    ...(code ? ([["Code", code]] as [string, string][]) : []),
  ];

  return (
    <PanelShell ref={ref} title={item.title} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="neutral">{kind}</Badge>
        {item.failed && <Badge tone="danger">Failed</Badge>}
        <StaleBadge id={pageId} file={item.file} />
      </div>
      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
        {rows.map(([dt, dd], i) => (
          <div key={i} className="contents">
            <dt className="text-fg-faint">{dt}</dt>
            <dd className="min-w-0 text-fg [overflow-wrap:anywhere]">{dd}</dd>
          </div>
        ))}
        {item.file && (
          <div className="contents">
            <dt className="self-center text-fg-faint">File</dt>
            <dd className="flex min-w-0 items-start gap-1 text-fg">
              <span className="min-w-0 flex-1 self-center font-mono [overflow-wrap:anywhere]">
                {item.file}
              </span>
              <CopyButton text={item.file} label="Copy path" size="xs" />
            </dd>
          </div>
        )}
      </dl>
      <div className="flex flex-wrap gap-2">
        {item.file && (
          <Button
            variant="secondary"
            size="sm"
            icon={<ImageIcon />}
            href={reportUrl(item.file)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open image
          </Button>
        )}
        {item.url && (
          <Button
            variant="secondary"
            size="sm"
            icon={<ExternalLink />}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open page
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          icon={<Scan />}
          tooltip="Fit selection (Shift+2)"
          onClick={onFit}
        >
          Fit
        </Button>
        {canRefresh && pageId && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw />}
            disabled={busy}
            tooltip={busy ? "A capture is already running" : "Capture this page again"}
            onClick={() => refresh([pageId])}
          >
            Capture again
          </Button>
        )}
        {onOrigin && (
          <Button
            variant="secondary"
            size="sm"
            icon={<CornerUpRight />}
            tooltip="Go to the original capture (double-click)"
            onClick={onOrigin}
          >
            Go to original
          </Button>
        )}
      </div>
    </PanelShell>
  );
};
