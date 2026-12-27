"use client";

import type { FC } from "react";
import { RefreshCw, Square, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Spinner } from "@/components/ui/spinner";
import { causeLines } from "@/libs/stale";
import { useStale } from "./stale-context";

/** Refait toutes les images obsolètes du rapport (`count`), suit l'avancée et dit l'erreur. */
export const RefreshAll: FC<{ count: number }> = ({ count }) => {
  const { report, ids, canRefresh, busy, progress, error, refresh, stop, clearError } = useStale();
  return (
    <>
      {progress && (
        <span className="flex items-center gap-2 text-xs text-fg-dim tabular-nums">
          <Spinner className="size-3.5" label="Refreshing" />
          Refreshing {progress.done}/{progress.total} {progress.total === 1 ? "page" : "pages"}
          <Button variant="secondary" size="sm" icon={<Square />} onClick={stop}>
            Stop
          </Button>
        </span>
      )}
      {!progress && report && canRefresh && count > 0 && (
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw />}
          disabled={busy}
          onClick={() => refresh()}
          tooltip={
            <span className="flex max-w-96 flex-col gap-0.5">
              <span>
                {busy
                  ? "A capture is already running"
                  : `Capture ${ids.size} ${ids.size === 1 ? "page" : "pages"} again. Files changed:`}
              </span>
              {!busy &&
                causeLines(report).map((line) => (
                  <span key={line} className="truncate font-mono text-2xs text-fg-dim">
                    {line}
                  </span>
                ))}
            </span>
          }
        >
          Refresh all ({count})
        </Button>
      )}
      {error && (
        <span role="alert" className="flex min-w-0 items-center gap-1">
          <Badge tone="danger" className="max-w-96 min-w-0 shrink">
            <span className="truncate" title={error}>
              {error}
            </span>
          </Badge>
          <IconButton size="xs" icon={<X />} label="Dismiss" onClick={clearError} />
        </span>
      )}
    </>
  );
};
