"use client";

import { Rocket } from "lucide-react";
import { useEffect, useMemo, useState, type FC, type ReactNode } from "react";
import type { LauncherInfo } from "@core/server/launcher-types";

import { CommandLine } from "./components/command-line";
import { RunForm } from "./components/run-form";
import { RunPanel } from "./components/run-panel";
import { useRun } from "./hooks/use-run";
import { fetchLauncherInfo } from "./libs/api";
import { buildCommand } from "./libs/command";
import { formError, initialForm, toRunRequest, type LauncherForm } from "./libs/form";
import { LAUNCHER_PAGES_HREF } from "./libs/routes";

type Load = { status: "loading" } | { status: "missing" } | { status: "ready"; info: LauncherInfo };

/** Page du lanceur (`render-atlas ui`) : options, lancement et suivi d'une capture. */
export const Launcher: FC = () => {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  useEffect(() => {
    void fetchLauncherInfo().then((info) =>
      setLoad(info ? { status: "ready", info } : { status: "missing" }),
    );
  }, []);
  return (
    <main className="mx-auto max-w-[1600px] px-6 py-8">
      {load.status === "loading" && <Notice text="Loading launcher…" />}
      {load.status === "missing" && (
        <Notice
          text="The launcher needs its server."
          detail={
            <>
              Start it with <code className="font-mono text-neutral-300">render-atlas ui</code>,
              then open the address it prints.
            </>
          }
        />
      )}
      {load.status === "ready" && <LauncherContent info={load.info} />}
    </main>
  );
};

const LauncherContent: FC<{ info: LauncherInfo }> = ({ info }) => {
  const [form, setForm] = useState<LauncherForm>(() => initialForm(info));
  const run = useRun(info.run);
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const command = useMemo(() => buildCommand(form, info), [form, info]);
  const running = run.status?.state === "running";

  const onRun = () => {
    const problem = formError(form);
    setFormProblem(problem);
    if (!problem) void run.start(toRunRequest(form, info));
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/[0.06] pb-6">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-neutral-500 uppercase">
            <Rocket className="size-3.5" aria-hidden />
            Launcher
          </div>
          <h1 className="truncate font-mono text-lg font-medium text-neutral-100">
            {info.configFile}
          </h1>
          <p className="text-sm text-neutral-500">
            {info.latestReport ? (
              <>
                Latest report:{" "}
                <a
                  href={LAUNCHER_PAGES_HREF}
                  className="font-mono text-neutral-300 underline-offset-2 hover:underline"
                >
                  {info.latestReport}
                </a>
              </>
            ) : (
              "No report yet"
            )}
          </p>
        </div>
      </header>
      <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <RunForm
          info={info}
          form={form}
          locked={running}
          busy={run.busy}
          error={formProblem ?? run.error}
          onChange={(next) => {
            setForm(next);
            setFormProblem(null);
          }}
          onRun={onRun}
        />
        <div className="min-w-0 space-y-6">
          {!running && <CommandLine label="Equivalent command" command={command} />}
          {run.status ? (
            <RunPanel
              status={run.status}
              log={run.log}
              busy={run.busy}
              onStop={() => void run.stop()}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-white/10 px-5 py-10 text-center text-sm text-neutral-500">
              Pick the options, then press Run. The log shows here.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

const Notice: FC<{ text: string; detail?: ReactNode }> = ({ text, detail }) => (
  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-6 py-12 text-center">
    <p className="text-sm text-neutral-200">{text}</p>
    {detail && <p className="mt-1.5 text-sm text-neutral-500">{detail}</p>}
  </div>
);
