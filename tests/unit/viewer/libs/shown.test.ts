import { describe, expect, it } from "vitest";

import { markLabel, pagesFor, shownMark } from "../../../../viewer/src/libs/shown.js";

const shown = {
  variants: { a: ["hover" as const], b: ["hover" as const, "open" as const] },
  scenarios: ["b"],
  toggles: ["b"],
  noToggles: ["a"],
};

describe("shownMark", () => {
  it("checks what every page shows, in part when only some do", () => {
    expect(shownMark(shown, ["a", "b"], "hover")).toEqual({ checked: true, on: ["a", "b"] });
    expect(shownMark(shown, ["a", "b"], "open")).toEqual({ checked: "mixed", on: ["b"] });
    expect(shownMark(shown, ["a", "b"], "scenarios")).toEqual({ checked: "mixed", on: ["b"] });
    expect(shownMark(shown, ["a"], "tooltip")).toEqual({ checked: false, on: [] });
  });

  it("checks nothing without data from the server", () => {
    expect(shownMark(undefined, ["a"], "hover").checked).toBe(false);
  });
});

describe("pagesFor", () => {
  it("drops the checked variant only for pages known to have no toggle", () => {
    expect(pagesFor(shown, ["a", "b"], "hover")).toEqual(["a", "b"]);
    expect(pagesFor(shown, ["a", "b"], "checked")).toEqual(["b"]);
    expect(pagesFor(shown, ["a"], "checked")).toEqual([]);
    // Rapport ancien : pas su, la ligne reste.
    expect(pagesFor(shown, ["a", "b", "old"], "checked")).toEqual(["b", "old"]);
    expect(pagesFor(undefined, ["a"], "checked")).toEqual(["a"]);
    // Déjà montrée : la ligne reste, pour pouvoir la retirer.
    const before = {
      variants: { a: ["checked" as const] },
      scenarios: [],
      toggles: [],
      noToggles: ["a"],
    };
    expect(pagesFor(before, ["a"], "checked")).toEqual(["a"]);
  });
});

describe("markLabel", () => {
  it("says how many pages of a section show it", () => {
    expect(markLabel("Open menus", { checked: "mixed", on: ["b"] }, 3)).toBe(
      "Open menus (1 of 3 pages)",
    );
    expect(markLabel("Hover", { checked: true, on: ["a"] }, 1)).toBe("Hover");
  });
});
