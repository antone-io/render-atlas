"use client";

import type { FC } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import Tooltip from "@/components/ui/tooltip";
import { cn } from "@/libs/cn";
import { changeLines, isFresh } from "@/libs/stale";
import { useStale } from "./stale-context";

type Props = {
  /** Page de l'image (`pageId`). */
  id: string | undefined;
  /** Son fichier : une image déjà refaite n'attend plus la fin de sa page. */
  file?: string | null;
  /** Icône seule : image trop petite à l'écran pour le texte. */
  compact?: boolean;
};

/**
 * Image dont le code a changé depuis sa capture. La bulle nomme les fichiers, un clic refait la page.
 * Rien si l'image est à jour ou si son état est inconnu.
 */
export const StaleBadge: FC<Props> = ({ id, file, compact }) => {
  const { report, ids, refreshing, canRefresh, busy, refresh } = useStale();
  if (!id || isFresh(report?.launcher?.refresh, file ?? null)) return null;
  const running = refreshing.has(id);
  const page = report?.pages[id];
  if (!running && !(page && ids.has(id))) return null;

  const text = running ? "Refreshing" : "Outdated";
  const hint = running
    ? "Capturing this page again…"
    : !canRefresh
      ? null
      : busy
        ? "A capture is already running"
        : "Click to capture this page again";
  return (
    <Tooltip
      lazy
      content={
        <span className="flex max-w-96 flex-col gap-0.5">
          {!running && page && (
            <>
              <span>Code changed since this capture</span>
              {changeLines(page).map((line) => (
                <span key={line} className="truncate font-mono text-2xs text-fg-dim">
                  {line}
                </span>
              ))}
            </>
          )}
          {hint && <span className="text-2xs text-fg-faint">{hint}</span>}
        </span>
      }
    >
      <button
        type="button"
        // Le canevas laisse ce clic au bouton (sinon : début d'un déplacement).
        data-canvas-action
        aria-label={compact ? text : undefined}
        disabled={running || busy || !canRefresh}
        onClick={(event) => {
          event.stopPropagation();
          refresh([id]);
        }}
        // Fond opaque : lisible sur une image claire.
        className="inline-flex rounded-full bg-app outline-none focus-visible:shadow-focus-ring enabled:cursor-pointer enabled:hover:brightness-125"
      >
        <Badge
          tone={running ? "info" : "warning"}
          className={cn(compact && "w-5 justify-center px-0")}
        >
          {running ? (
            <Spinner className="size-3" label="Refreshing" />
          ) : (
            <RefreshCw className="size-3" aria-hidden />
          )}
          {!compact && text}
        </Badge>
      </button>
    </Tooltip>
  );
};
