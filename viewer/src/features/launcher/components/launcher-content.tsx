"use client";

import { Rocket, Terminal } from "lucide-react";
import { useEffect, useMemo, useState, type FC } from "react";
import type { LauncherInfo } from "@core/server/launcher-types";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

import { useRun } from "../hooks/use-run";
import { buildCommand } from "../libs/command";
import { formError, toRunRequest, type LauncherForm } from "../libs/form";
import { loadForm, saveForm } from "../libs/form-storage";
import { parseCommand } from "../libs/parse-command";
import { LAUNCHER_PAGES_HREF } from "../libs/routes";
import { CommandEditor } from "./command-editor";
import { RunForm } from "./run-form";
import { RunPanel } from "./run-panel";

/** `localStorage`, ou null s'il est refusé (navigation privée, réglages du navigateur). */
function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Lanceur prêt : en-tête, formulaire à gauche, commande et suivi du run à droite. */
export const LauncherContent: FC<{ info: LauncherInfo }> = ({ info }) => {
  // Choix gardés dans le navigateur : on les retrouve en revenant sur la page.
  const [form, setForm] = useState<LauncherForm>(() => loadForm(info, browserStorage()));
  useEffect(() => saveForm(info, form, browserStorage()), [form, info]);
  const run = useRun(info.run);
  const [formProblem, setFormProblem] = useState<string | null>(null);
  // Commande en cours d'écriture, gardée telle quelle : la réécrire ferait sauter le curseur. Null :
  // la commande des options.
  const [draft, setDraft] = useState<{ text: string; error: string | null } | null>(null);
  const command = useMemo(() => buildCommand(form, info), [form, info]);
  const running = run.status?.state === "running";

  const onCommand = (text: string) => {
    setFormProblem(null);
    try {
      setForm(parseCommand(text, info));
      setDraft({ text, error: null });
    } catch (error) {
      // Options gardées : celles de la dernière commande valide.
      setDraft({ text, error: error instanceof Error ? error.message : String(error) });
    }
  };

  const onRun = () => {
    const problem = draft?.error ?? formError(form, info);
    setFormProblem(problem);
    if (problem) return;
    // Un nom désigne une seule version : vidé dès que la capture part, il ne nomme pas la suivante.
    void run.start(toRunRequest(form, info)).then((started) => {
      if (!started) return;
      setForm((f) => ({ ...f, name: "" }));
      setDraft(null);
    });
  };

  return (
    <>
      <PageHeader
        icon={<Rocket />}
        eyebrow="Launcher"
        title={<span className="font-mono">{info.configFile}</span>}
        description={
          info.latestReport ? (
            <>
              Latest report:{" "}
              <a
                href={LAUNCHER_PAGES_HREF}
                className="font-mono text-fg-dim underline-offset-2 transition-colors duration-[120ms] ease-out hover:text-fg hover:underline"
              >
                {info.latestReport}
              </a>
            </>
          ) : (
            "No report yet"
          )
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <RunForm
          info={info}
          form={form}
          locked={running}
          busy={run.busy}
          error={formProblem ?? run.error}
          onChange={(next) => {
            setForm(next);
            setDraft(null);
            setFormProblem(null);
          }}
          onRun={onRun}
        />
        <div className="flex min-w-0 flex-col gap-6">
          {!running && (
            <CommandEditor
              value={draft?.text ?? command}
              error={draft?.error ?? null}
              busy={run.busy}
              onChange={onCommand}
              onRun={onRun}
            />
          )}
          {run.status ? (
            <RunPanel
              status={run.status}
              log={run.log}
              busy={run.busy}
              onStop={() => void run.stop()}
            />
          ) : (
            <EmptyState
              icon={<Terminal />}
              title="No run yet"
              description="Pick the options, then press Run. The log shows here."
            />
          )}
        </div>
      </div>
    </>
  );
};
