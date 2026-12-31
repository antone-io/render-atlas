import { describe, expect, it } from "vitest";

import { countImages } from "../../../../src/report/images.js";

describe("countImages", () => {
  it("adds pages, scenario steps and states", () => {
    expect(
      countImages({
        results: [{ file: "a.png" }, { file: "b.png" }],
        scenarios: [{ steps: [{}, { file: "s-1.png" }, { file: "s-2.png" }] }],
        states: [{ states: { rest: { file: "rest.png" }, checked: { file: "checked.png" } } }],
      }),
    ).toBe(6);
  });

  it("skips what has no image: failed page, step without capture, state without change", () => {
    const same = { same: true } as { file?: string };
    expect(
      countImages({
        results: [{ file: null }],
        scenarios: [{ steps: [{}] }, { steps: [] }],
        states: [{ states: { rest: { file: "rest.png" }, hover: same, focus: undefined } }],
      }),
    ).toBe(1);
  });

  it("counts a file once, and nothing without sources", () => {
    expect(countImages({ results: [{ file: "a.png" }, { file: "a.png" }] })).toBe(1);
    expect(countImages({})).toBe(0);
  });
});
