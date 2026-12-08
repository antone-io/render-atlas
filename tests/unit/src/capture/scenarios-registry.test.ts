import { describe, expect, it } from "vitest";

import {
  DANGER_RE,
  defineScenarios,
  resolveText,
  validateScenario,
} from "../../../../src/capture/scenarios/registry.js";
import type { Scenario } from "../../../../src/capture/scenarios/types.js";

const messages = { common: { select: "Select", remove: "Remove", new: "New" } };

const valid: Scenario = {
  name: "selection",
  title: "Selection mode",
  steps: [
    { action: "click", target: { role: "button", name: { t: "common.select" } } },
    { action: "capture", name: "mode" },
  ],
};

describe("resolveText", () => {
  it("keeps strings and RegExps", () => {
    expect(resolveText("Hello", {})).toBe("Hello");
    expect(resolveText(/hi/i, {})).toEqual(/hi/i);
  });

  it("reads a translation key", () => {
    expect(resolveText({ t: "common.select" }, messages)).toBe("Select");
  });

  it("throws on a missing key", () => {
    expect(() => resolveText({ t: "common.nope" }, messages)).toThrow(
      "missing translation key: common.nope",
    );
  });
});

describe("DANGER_RE", () => {
  it("matches destructive labels in English and French", () => {
    for (const label of ["Delete", "Supprimer", "Log out", "Save", "Créer", "Send", "Confirm"])
      expect(DANGER_RE.test(label)).toBe(true);
    for (const label of ["Select", "Open menu", "Settings", "New"])
      expect(DANGER_RE.test(label)).toBe(false);
  });
});

describe("validateScenario", () => {
  it("accepts a valid scenario", () => {
    expect(validateScenario(valid, [messages])).toEqual([]);
  });

  it("refuses a destructive label, also through a translation key and within", () => {
    const scenario: Scenario = {
      ...valid,
      steps: [
        { action: "click", target: { role: "button", name: { t: "common.remove" } } },
        {
          action: "hover",
          target: { text: "Open", within: { role: "dialog", name: "Delete site" } },
        },
        { action: "capture", name: "x" },
      ],
    };
    const problems = validateScenario(scenario, [messages]);
    expect(problems).toContain('step 1 (click): destructive label "Remove"');
    expect(problems).toContain('step 2 (hover) (within): destructive label "Delete site"');
  });

  it("checks every locale", () => {
    const fr = { common: { select: "Sélectionner" } };
    const problems = validateScenario(valid, [messages, {}, fr]);
    expect(problems).toEqual(["step 1 (click): missing translation key: common.select"]);
  });

  it("asks for submit: validation on Enter", () => {
    const scenario: Scenario = {
      ...valid,
      steps: [
        { action: "press", key: "Enter", target: { label: "URL" } },
        { action: "capture", name: "x" },
      ],
    };
    expect(validateScenario(scenario)).toEqual([
      'step 1 (press): Enter submits the form, submit: "validation" is required',
    ]);
  });

  it("reports the shape problems", () => {
    const bad = {
      name: "Bad Name",
      title: "",
      steps: [
        { action: "jump" },
        { action: "click" },
        { action: "fill", target: { css: "input", testId: "x" } },
        { action: "wait", ms: 0 },
        { action: "capture", name: "one", height: 200 },
        { action: "capture", name: "one" },
      ],
    } as unknown as Scenario;
    expect(validateScenario(bad)).toEqual([
      "name must be kebab-case",
      "title is required",
      "step 1 (jump): unknown action",
      "step 2 (click): target is required",
      "step 3 (fill): target needs exactly one of role, testId, label, text, css",
      "step 3 (fill): value is required",
      "step 4 (wait): ms is required",
      "step 5 (capture): height must be a number > 0, with a target",
      'step 6 (capture): capture "one" appears twice',
    ]);
  });

  it("needs steps and a capture", () => {
    expect(validateScenario({ name: "a", title: "A", steps: [] })).toEqual(["at least one step"]);
    expect(
      validateScenario({ name: "a", title: "A", steps: [{ action: "wait", ms: 10 }] }),
    ).toEqual(["at least one capture"]);
  });
});

describe("validateScenario: pages and checks", () => {
  const capture = { action: "capture", name: "x" } as const;

  it("accepts expectText, expectUrl and goto with navigate", () => {
    const scenario: Scenario = {
      ...valid,
      navigate: true,
      steps: [
        { action: "goto", path: "/sites/new?tab=1" },
        { action: "expectUrl", path: "/sites/new" },
        { action: "expectUrl", path: /^\/sites\/\d+$/ },
        { action: "expectText", text: { t: "common.new" }, target: { role: "dialog" } },
        { action: "expectText", text: /ready/i },
        capture,
      ],
    };
    expect(validateScenario(scenario, [messages])).toEqual([]);
  });

  it("refuses goto without navigate, and a path that is not local", () => {
    const steps = [
      { action: "goto", path: "/ok" },
      { action: "goto", path: "//evil.com/x" },
      { action: "goto", path: "https://evil.com" },
      { action: "goto", path: "/a//b" },
      { action: "goto", path: "/redirect?to=http://evil.com" },
      capture,
    ] as Scenario["steps"];
    expect(validateScenario({ ...valid, steps })).toEqual([
      "step 1 (goto): goto needs navigate: true",
      'step 2 (goto): path must be a local path starting with "/"',
      "step 2 (goto): goto needs navigate: true",
      'step 3 (goto): path must be a local path starting with "/"',
      "step 3 (goto): goto needs navigate: true",
      'step 4 (goto): path must be a local path starting with "/"',
      "step 4 (goto): goto needs navigate: true",
      'step 5 (goto): path must be a local path starting with "/"',
      "step 5 (goto): goto needs navigate: true",
    ]);
  });

  it("checks the expectText text and target, and the expectUrl path", () => {
    const bad = {
      ...valid,
      steps: [
        { action: "expectText" },
        { action: "expectText", text: "" },
        { action: "expectText", text: { t: "common.nope" } },
        { action: "expectText", text: "Hi", target: { role: "button", name: "Delete" } },
        { action: "expectUrl", path: "sites" },
        { action: "expectUrl" },
        capture,
      ],
    } as unknown as Scenario;
    expect(validateScenario(bad, [messages])).toEqual([
      "step 1 (expectText): text is required",
      "step 2 (expectText): text is required",
      "step 3 (expectText): missing translation key: common.nope",
      'step 4 (expectText): destructive label "Delete"',
      'step 5 (expectUrl): path must start with "/" or be a RegExp',
      'step 6 (expectUrl): path must start with "/" or be a RegExp',
    ]);
  });

  it("still refuses a destructive click in a navigate scenario", () => {
    const scenario: Scenario = {
      ...valid,
      navigate: true,
      steps: [{ action: "click", target: { role: "button", name: "Log out" } }, capture],
    };
    expect(validateScenario(scenario)).toEqual(['step 1 (click): destructive label "Log out"']);
  });
});

describe("defineScenarios", () => {
  it("returns the list as is", () => {
    const list = [valid];
    expect(defineScenarios(list)).toBe(list);
  });
});
