"use client";

import { Frame, LayoutGrid, Square, Terminal } from "lucide-react";
import { useEffect, useState, type FC } from "react";
import type { RunStatus } from "@core/server/launcher-types";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CodeBlock, LogView } from "@/components/ui/code-block";
import { StatusBadge } from "@/components/ui/status-badge";

import { LAUNCHER_CANVAS_HREF, LAUNCHER_PAGES_HREF } from "../libs/routes";
import { formatDuration, runDuration, STATE_LABEL, STATE_TONE } from "../libs/run";

type Props = { status: RunStatus; log: string[]; busy: boolean; onStop: () => void };

/** Suivi d'un run : état, durée, log en direct, arrêt, puis lien vers la galerie. */
export const RunPanel: FC<Props> = ({ status, log, busy, onStop }) => {
  const running = status.state === "running";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const exited = status.exitCode !== undefined && status.exitCode !== null && !running;

  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-3">
          <StatusBadge tone={STATE_TONE[status.state]} pulse={running}>
            {STATE_LABEL[status.state]}
          </StatusBadge>
          <span className="text-fg tabular-nums">{formatDuration(runDuration(status, now))}</span>
        </span>
      }
      description={
        <>
          Run #{status.id}
          {exited && <> · Exit code {status.exitCode}</>}
        </>
      }
      actions={
        // Pendant la capture : galerie et canevas dans un autre onglet, mis à jour chaque seconde.
        <span className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<LayoutGrid />}
            href={LAUNCHER_PAGES_HREF}
            target={running ? "_blank" : undefined}
          >
            {running ? "Live gallery" : "Open gallery"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<Frame />}
            href={LAUNCHER_CANVAS_HREF}
            target={running ? "_blank" : undefined}
          >
            {running ? "Live canvas" : "Canvas"}
          </Button>
          {running && (
            <Button
              variant="secondary"
              size="sm"
              icon={<Square />}
              disabled={busy}
              onClick={onStop}
            >
              Stop
            </Button>
          )}
        </span>
      }
      wellClassName="space-y-4"
    >
      <CodeBlock
        label="Command"
        icon={<Terminal />}
        code={status.command}
        copyLabel="Copy command"
      />
      {status.reportDir && (
        <p className="text-2xs text-fg-faint">
          Report: <code className="font-mono text-fg-dim">{status.reportDir}</code>
        </p>
      )}
      <LogView
        lines={log}
        follow
        emptyText={running ? "Waiting for output…" : "No output."}
        className="h-[28rem] max-h-none"
      />
    </Card>
  );
};
