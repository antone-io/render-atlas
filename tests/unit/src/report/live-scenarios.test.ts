import { describe, expect, it } from "vitest";

import {
  endScenario,
  replaceScenario,
  withNewSteps,
} from "../../../../src/report/live-scenarios.js";
import type { ScenarioRecord, ScenarioStepRecord } from "../../../../src/report/scenarios-types.js";

const shot = (name: string, file?: string): ScenarioStepRecord => ({
  action: "capture",
  label: `capture "${name}"`,
  status: "ok",
  name,
  ...(file ? { file } : {}),
});
const click: ScenarioStepRecord = { action: "click", label: "click a", status: "ok" };
const scenario = (
  steps: ScenarioStepRecord[],
  more: Partial<ScenarioRecord> = {},
): ScenarioRecord => ({
  route: "/a",
  routeKey: "a",
  locale: "en",
  viewport: "desktop",
  url: "http://localhost/a",
  name: "s",
  title: "S",
  status: "ok",
  steps,
  blocked: [],
  ...more,
});
const running = (...steps: ScenarioStepRecord[]) =>
  scenario(steps, { status: "failed", running: true });
const files = (s: ScenarioRecord | null) => s?.steps.flatMap((step) => step.file ?? []);

describe("replaceScenario", () => {
  const before = scenario([click, shot("one", "old-1"), click, shot("two", "old-2")]);

  it("replaces one image at a time while the scenario plays", () => {
    expect(replaceScenario(before, running(click, shot("one")))).toBe(before);
    const first = replaceScenario(before, running(click, shot("one", "new-1"), click));
    expect(files(first)).toEqual(["new-1", "old-2"]);
    expect(first).toMatchObject({ status: "ok", running: true });
  });

  it("shows a new scenario from its first image", () => {
    expect(replaceScenario(undefined, running(click))).toBeNull();
    const next = running(shot("one", "new-1"));
    expect(replaceScenario(undefined, next)).toBe(next);
  });

  it("puts an added step after the previous one, and drops the removed ones at the end", () => {
    const live = running(shot("zero", "new-0"), shot("one", "new-1"), shot("half", "new-h"));
    expect(files(withNewSteps(before, live))).toEqual(["new-0", "new-1", "new-h", "old-2"]);
    const done = scenario([shot("one", "new-1"), shot("half", "new-h")]);
    expect(replaceScenario(before, done)).toBe(done);
  });

  it("keeps every previous image of a failed scenario, and says why", () => {
    const failed = scenario(
      [shot("one", "new-1"), { ...click, status: "failed", reason: "not found" }],
      { status: "failed" },
    );
    const kept = replaceScenario(before, failed);
    expect(files(kept)).toEqual(["old-1", "old-2"]);
    expect(kept).toMatchObject({
      status: "failed",
      error: "Previous images kept: step 2/2, click a: not found",
    });
    // Nouvel échec : les mêmes images restent encore.
    expect(files(replaceScenario(kept!, failed))).toEqual(["old-1", "old-2"]);
    // Images d'avant déjà incomplètes : rien de mieux à garder.
    expect(replaceScenario(failed, failed)).toBe(failed);
  });
});

describe("endScenario", () => {
  it("closes a scenario cut in the middle, and leaves a finished one alone", () => {
    const done = scenario([shot("one", "1")]);
    expect(endScenario(done)).toBe(done);
    expect(endScenario({ ...done, running: true })).toEqual(done);
    expect(endScenario(running(shot("one", "1")))).toEqual(
      scenario([shot("one", "1")], { status: "failed", error: "stopped before its end" }),
    );
  });
});
