import { Play } from "lucide-react";
import type { FC } from "react";
import type { LauncherInfo } from "@core/server/launcher-types";

import { Button } from "@/components/ui/button";

import { toggleValue, type LauncherForm } from "../libs/form";
import { CheckGroup } from "./check-group";
import { Field, INPUT_CLASS } from "./field";
import { ScalePicker } from "./scale-picker";
import { ToggleRow } from "./toggle-row";

type Props = {
  info: LauncherInfo;
  form: LauncherForm;
  /** Un run tourne : formulaire figé. */
  locked: boolean;
  busy: boolean;
  error: string | null;
  onChange: (form: LauncherForm) => void;
  onRun: () => void;
};

/** Options de la capture, mêmes flags que `render-atlas capture`. */
export const RunForm: FC<Props> = ({ info, form, locked, busy, error, onChange, onRun }) => {
  const set = <K extends keyof LauncherForm>(key: K, value: LauncherForm[K]) =>
    onChange({ ...form, [key]: value });
  return (
    <form
      className="space-y-5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        onRun();
      }}
    >
      <fieldset disabled={locked} className="space-y-5">
        <Field
          label="Routes"
          htmlFor="launcher-only"
          hint={
            <>
              Same as <code className="font-mono">--only</code>: routes or page paths containing
              the text (a page URL works), exact with a final <code className="font-mono">$</code>,
              comma-separated (<code className="font-mono">/blog,/about$</code>). Empty: every route.
            </>
          }
        >
          <input
            id="launcher-only"
            className={`${INPUT_CLASS} font-mono`}
            placeholder="All routes"
            value={form.only}
            onChange={(e) => set("only", e.target.value)}
          />
        </Field>
        <CheckGroup
          label="Locales"
          options={info.locales}
          selected={form.locales}
          onToggle={(v) => set("locales", toggleValue(form.locales, v, info.locales))}
        />
        <CheckGroup
          label="Viewports"
          options={info.viewports}
          selected={form.viewports}
          onToggle={(v) => set("viewports", toggleValue(form.viewports, v, info.viewports))}
        />
        <div className="grid grid-cols-[minmax(0,7rem)_auto] items-end gap-4">
          <Field label="Workers" htmlFor="launcher-workers">
            <input
              id="launcher-workers"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              className={`${INPUT_CLASS} tabular-nums`}
              value={form.workers}
              onChange={(e) => set("workers", e.target.value)}
            />
          </Field>
          <Field label="Scale">
            <ScalePicker value={form.scale} disabled={locked} onChange={(v) => set("scale", v)} />
          </Field>
        </div>
        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <ToggleRow
            label="States"
            hint="Hover, focus and open states of interactive elements."
            checked={form.states}
            onChange={(v) => set("states", v)}
          />
          {form.states && (
            <div className="grid grid-cols-2 gap-4 pl-6">
              <Field label="Max per page" htmlFor="launcher-states-max">
                <input
                  id="launcher-states-max"
                  type="number"
                  min={1}
                  step={1}
                  className={`${INPUT_CLASS} tabular-nums`}
                  value={form.statesMax}
                  onChange={(e) => set("statesMax", e.target.value)}
                />
              </Field>
              <Field label="Time per page (s)" htmlFor="launcher-states-time">
                <input
                  id="launcher-states-time"
                  type="number"
                  min={5}
                  step={1}
                  className={`${INPUT_CLASS} tabular-nums`}
                  value={form.statesTime}
                  onChange={(e) => set("statesTime", e.target.value)}
                />
              </Field>
            </div>
          )}
          <ToggleRow
            label="Scenarios"
            hint={
              info.scenarios ? "Play the scenarios of the config." : "No scenarios in the config."
            }
            checked={form.scenarios && info.scenarios}
            disabled={!info.scenarios}
            onChange={(v) => set("scenarios", v)}
          />
        </div>
      </fieldset>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="secondary"
        size="md"
        fullWidth
        icon={<Play />}
        disabled={locked || busy}
      >
        Run
      </Button>
    </form>
  );
};
