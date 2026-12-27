"use client";

import { useEffect, useState, type FC, type Ref } from "react";
import { Check, Copy, Crosshair, RefreshCw, Scan, X } from "lucide-react";
import { useStale } from "@/components/stale/stale-context";
import { Button } from "@/components/ui/button";
import { reportDirFromUrl } from "@/libs/capture-context";
import { copyText } from "@/libs/clipboard";
import type { CanvasItem } from "../libs/layout";
import { groupContext, groupPaths, pagesOf } from "../libs/selection";
import { PanelShell } from "./selection-panel";

type Props = {
  ref?: Ref<HTMLDivElement>;
  /** Captures choisies, au moins deux. */
  items: CanvasItem[];
  onClose: () => void;
  onFit: () => void;
};

type Copied = { what: "context" | "paths"; ok: boolean };

const copyLabel = (copied: Copied | null, what: Copied["what"], label: string) =>
  copied?.what !== what ? label : copied.ok ? "Copied" : "Copy failed";

/** Panneau d'un groupe de captures : leur nombre et les actions sur toutes. */
export const GroupPanel: FC<Props> = ({ ref, items, onClose, onFit }) => {
  const { canRefresh, busy, refresh } = useStale();
  const [copied, setCopied] = useState<Copied | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const pages = pagesOf(items);
  const pageCount = `${pages.length} page${pages.length > 1 ? "s" : ""}`;
  // Texte fait au clic : un groupe peut avoir des milliers de captures.
  const copy = (what: Copied["what"]) => {
    const text = (what === "context" ? groupContext : groupPaths)(
      items,
      reportDirFromUrl(window.location.href),
    );
    void copyText(text).then((ok) => setCopied({ what, ok }));
  };
  const copyIcon = (what: Copied["what"], icon: React.ReactNode) =>
    copied?.what === what && copied.ok ? <Check className="text-success" /> : icon;

  return (
    <PanelShell ref={ref} title={`${items.length} captures selected`} onClose={onClose}>
      {pages.length > 0 && <p className="text-xs text-fg-faint">From {pageCount}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={copyIcon("context", <Crosshair />)}
          onClick={() => copy("context")}
        >
          {copyLabel(copied, "context", "Copy context")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={copyIcon("paths", <Copy />)}
          disabled={!items.some((it) => it.file)}
          onClick={() => copy("paths")}
        >
          {copyLabel(copied, "paths", "Copy paths")}
        </Button>
        {canRefresh && pages.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw />}
            disabled={busy}
            tooltip={busy ? "A capture is already running" : "Capture these pages again"}
            onClick={() => refresh(pages)}
          >
            Capture {pageCount} again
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
        <Button variant="secondary" size="sm" icon={<X />} tooltip="Esc" onClick={onClose}>
          Clear selection
        </Button>
      </div>
    </PanelShell>
  );
};
