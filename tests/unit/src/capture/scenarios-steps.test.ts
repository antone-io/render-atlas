import { describe, expect, it } from "vitest";

import { describeTarget, stepLabel } from "../../../../src/capture/scenarios/steps.js";

describe("stepLabel", () => {
  it("describes the existing steps", () => {
    expect(stepLabel({ action: "click", target: { role: "button", name: "Select" } })).toBe(
      'click button "Select"',
    );
    expect(stepLabel({ action: "fill", target: { label: "URL" }, value: "a" })).toBe(
      'fill "a" in field "URL"',
    );
    expect(stepLabel({ action: "press", key: "Escape" })).toBe("press Escape");
    expect(stepLabel({ action: "wait", ms: 200 })).toBe("wait 200 ms");
    expect(stepLabel({ action: "capture", name: "mode" })).toBe('capture "mode"');
  });

  it("describes expectText, with or without a target", () => {
    expect(stepLabel({ action: "expectText", text: "Saved" })).toBe('expectText "Saved"');
    expect(stepLabel({ action: "expectText", text: { t: "common.done" } })).toBe(
      'expectText "common.done"',
    );
    expect(stepLabel({ action: "expectText", text: /done/i, target: { role: "dialog" } })).toBe(
      'expectText "/done/i" in dialog',
    );
  });

  it("describes expectUrl and goto", () => {
    expect(stepLabel({ action: "expectUrl", path: "/sites/new" })).toBe("expectUrl /sites/new");
    expect(stepLabel({ action: "expectUrl", path: /^\/sites\/\d+$/ })).toBe(
      "expectUrl /^\\/sites\\/\\d+$/",
    );
    expect(stepLabel({ action: "goto", path: "/settings" })).toBe("goto /settings");
  });
});

describe("describeTarget", () => {
  it("joins a list and adds nth and within", () => {
    expect(describeTarget([{ testId: "a" }, { text: "B", nth: 1, within: { css: ".menu" } }])).toBe(
      '[data-testid=a] + text "B" #2 in .menu',
    );
  });
});
