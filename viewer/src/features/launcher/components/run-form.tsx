import { Layers, Play } from "lucide-react";
import type { FC } from "react";
import type { LauncherInfo } from "@core/server/launcher-types";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { CheckGroup } from "@/components/ui/check-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedFilter } from "@/components/ui/segmented-filter";

import {
  isWholeApp,
  parseScale,
  personaIds,
  SCALE_OPTIONS,
  toggleValue,
  wholeAppForm,
  type LauncherForm,
} from "../libs/form";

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
    <Card
      title="Options"
      description="Same flags as render-atlas capture."
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={<Layers />}
          tooltip="Every route and viewport, with states and scenarios"
          disabled={locked || isWholeApp(form, info)}
          onClick={() => onChange(wholeAppForm(form, info))}
        >
          Whole app
        </Button>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onRun();
        }}
      >
        <fieldset disabled={locked} className="space-y-5">
          <Field
            label="Name"
            htmlFor="launcher-name"
            hint="Optional. Helps to find this version in the gallery."
          >
            <Input
              id="launcher-name"
              placeholder="Mobile redesign"
              maxLength={80}
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <Field
            label="Routes"
            htmlFor="launcher-only"
            hint={
              <>
                Same as <code className="font-mono">--only</code>: routes or page paths containing
                the text (a page URL works), exact with a final <code className="font-mono">$</code>
                , comma-separated (<code className="font-mono">/blog,/about$</code>). Empty: every
                route.
              </>
            }
          >
            <Input
              id="launcher-only"
              className="font-mono"
              placeholder="All routes"
              value={form.only}
              onChange={(e) => set("only", e.target.value)}
            />
          </Field>
          <Checkbox
            label="Include child pages"
            hint={
              form.children
                ? "The page and every page under it (/parametres → /parametres/general…)."
                : "Only this exact page or route."
            }
            checked={form.children}
            disabled={!form.only.trim()}
            onChange={(v) => set("children", v)}
          />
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
          {personaIds(info).length > 0 && (
            <CheckGroup
              label="Accounts"
              options={personaIds(info)}
              selected={form.personas}
              onToggle={(v) => set("personas", toggleValue(form.personas, v, personaIds(info)))}
            />
          )}
          <div className="grid grid-cols-[minmax(0,7rem)_auto] items-end gap-4">
            <Field label="Workers" htmlFor="launcher-workers">
              <Input
                id="launcher-workers"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                className="tabular-nums"
                value={form.workers}
                onChange={(e) => set("workers", e.target.value)}
              />
            </Field>
            <Field label="Scale">
              <SegmentedFilter
                label="Scale"
                value={String(form.scale)}
                options={SCALE_OPTIONS}
                disabled={locked}
                onChange={(v) => set("scale", parseScale(v))}
              />
            </Field>
          </div>
          <div className="space-y-3 border-t border-divider pt-4">
            <Checkbox
              label="States"
              hint="Hover, focus and open states of interactive elements."
              checked={form.states}
              onChange={(v) => set("states", v)}
            />
            {form.states && (
              <div className="grid grid-cols-2 gap-4 pl-6.5">
                <Field label="Max per page" htmlFor="launcher-states-max">
                  <Input
                    id="launcher-states-max"
                    type="number"
                    min={1}
                    step={1}
                    className="tabular-nums"
                    value={form.statesMax}
                    onChange={(e) => set("statesMax", e.target.value)}
                  />
                </Field>
                <Field label="Time per page (s)" htmlFor="launcher-states-time">
                  <Input
                    id="launcher-states-time"
                    type="number"
                    min={5}
                    step={1}
                    className="tabular-nums"
                    value={form.statesTime}
                    onChange={(e) => set("statesTime", e.target.value)}
                  />
                </Field>
              </div>
            )}
            <Checkbox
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
        {error && <Callout tone="danger" title={error} />}
        <Button
          type="submit"
          variant="primary"
          size="md"
          fullWidth
          icon={<Play />}
          disabled={locked || busy}
        >
          Run
        </Button>
      </form>
    </Card>
  );
};
