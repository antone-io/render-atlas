"use client";

import { LayoutGrid, Square } from "lucide-react";
import { useEffect, useRef, useState, type FC } from "react";
import type { RunStatus } from "@core/server/launcher-types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { LAUNCHER_PAGES_HREF } from "../libs/routes";
import { formatDuration, runDuration, STATE_LABEL, STATE_TONE } from "../libs/run";
import { CommandLine } from "./command-line";

type Props = { status: RunStatus; log: string[]; busy: boolean; onStop: () => void };

/** Écart en pixels sous lequel le log est considéré « en bas » : il suit alors les nouvelles lignes. */
const STICK_PX = 24;

/** Suivi d'un run : état, durée, log en direct, arrêt, puis lien vers la galerie. */
export const RunPanel: FC<Props> = ({ status, log, busy, onStop }) => {
  const running = status.state === "running";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  // Défilement auto, sauf si l'utilisateur est remonté lire le log.
  const logRef = useRef<HTMLPreElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = logRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [log]);

  return (
    <section className="space-y-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
      <header className="flex flex-wrap items-center gap-3">
        <Badge tone={STATE_TONE[status.state]}>{STATE_LABEL[status.state]}</Badge>
        <span className="text-sm text-neutral-300 tabular-nums">
          {formatDuration(runDuration(status, now))}
        </span>
        <span className="text-xs text-neutral-500">Run #{status.id}</span>
        {status.exitCode !== undefined && status.exitCode !== null && !running && (
          <span className="text-xs text-neutral-500">Exit code {status.exitCode}</span>
        )}
        <div className="ml-auto flex items-center gap-2">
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
          {!running && (
            <Button variant="secondary" size="sm" icon={<LayoutGrid />} href={LAUNCHER_PAGES_HREF}>
              Open gallery
            </Button>
          )}
        </div>
      </header>
      <CommandLine label="Command" command={status.command} />
      {status.reportDir && (
        <p className="text-xs text-neutral-500">
          Report: <code className="font-mono text-neutral-300">{status.reportDir}</code>
        </p>
      )}
      <pre
        ref={logRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
        }}
        className="h-[28rem] overflow-auto rounded-lg border border-white/[0.06] bg-black/40 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-neutral-300"
      >
        {log.length ? log.join("\n") : running ? "Waiting for output…" : "No output."}
      </pre>
    </section>
  );
};
