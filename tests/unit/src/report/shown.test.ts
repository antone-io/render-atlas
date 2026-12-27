import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { removeShown, removeVariants, shownIn } from "../../../../src/report/shown.js";
import type { ScenariosReport } from "../../../../src/report/scenarios-types.js";
import {
  VARIANT_KEYS,
  type StatesItem,
  type StatesJson,
} from "../../../../src/report/states-types.js";
import { moveStep, undoState } from "../../../../src/report/undo.js";
import { makeTempDir, writeFile } from "../../helpers.js";

const at = { locale: "en", viewport: "desktop" };
const page = (routeKey: string) => ({ route: `/${routeKey}`, routeKey, url: `/${routeKey}` });
const image = (name: string) => ({ file: `${name}.png` });
const item = (key: string, routeKey: string, more: Partial<StatesItem>): StatesItem => ({
  ...at,
  key,
  file: key,
  label: key,
  component: key,
  text: "",
  page: page(routeKey),
  occurrences: 1,
  alsoOn: [],
  states: {},
  ...more,
});
const HOME = "en/desktop/home";
const ABOUT = "en/desktop/about";
const states = (): StatesJson => ({
  items: [
    item("button", "home", {
      states: {
        rest: image("r"),
        hover: image("h"),
        focus: { same: true },
        active: { note: "no" },
      },
    }),
    item("select", "home", { states: { rest: image("r"), "open-hover": image("o") } }),
    item("menu", "home", {
      states: { rest: image("m") },
      shownBy: { trigger: "select", text: "", action: "click" },
    }),
    item("link", "about", { states: { rest: image("r"), hover: image("h") } }),
  ],
  pages: ["home", "about"].map((key) => ({
    ...at,
    ...page(key),
    found: 3,
    captured: 3,
    duplicates: 0,
    truncated: false,
    ms: 1,
  })),
});
const scenarios = {
  version: 1,
  scenarios: [{ ...at, ...page("home"), name: "a", steps: [] }],
} as unknown as ScenariosReport;
const keysOf = (json: StatesJson) =>
  json.items.map((it) => `${it.key}: ${Object.keys(it.states).join(" ")}`);

describe("shownIn", () => {
  it("lists the variants and scenarios of each page, without simple notes", () => {
    const summary = {
      results: [
        { ...at, ...page("home"), toggles: true },
        { ...at, ...page("about"), toggles: false },
        // Capturée avant ce champ : dans aucune liste.
        { ...at, ...page("old") },
      ],
    };
    expect(shownIn(states(), scenarios, summary as never)).toEqual({
      variants: { [HOME]: ["hover", "focus", "open"], [ABOUT]: ["hover"] },
      scenarios: [HOME],
      toggles: [HOME],
      noToggles: [ABOUT],
    });
    expect(shownIn(null, null, null)).toEqual({
      variants: {},
      scenarios: [],
      toggles: [],
      noToggles: [],
    });
  });
});

describe("removeVariants", () => {
  it("removes one variant from the chosen pages only", () => {
    const next = removeVariants(states(), new Set([HOME]), ["hover"]);
    expect(keysOf(next)).toEqual([
      "button: rest focus active",
      "select: rest open-hover",
      "menu: rest",
      "link: rest hover",
    ]);
  });

  it("removes an element that only shows its rest, and what an open menu showed", () => {
    const next = removeVariants(states(), new Set([HOME]), ["open"]);
    expect(keysOf(next)).toEqual(["button: rest hover focus active", "link: rest hover"]);
    expect(next.pages.map((p) => p.captured)).toEqual([1, 3]);
  });
});

describe("a pop-up", () => {
  const json = (): StatesJson => ({
    ...states(),
    items: [
      ...states().items,
      item("window", "home", {
        states: { popup: image("w") },
        shownBy: { trigger: "Button", text: "New", action: "click" },
      }),
    ],
  });

  it("is its own variant, not what an open menu showed", () => {
    expect(shownIn(json(), null, null).variants[HOME]).toEqual(["hover", "focus", "open", "popup"]);
    const home = new Set([HOME]);
    expect(keysOf(removeVariants(json(), home, ["open"]))).toContain("window: popup");
    expect(keysOf(removeVariants(json(), home, ["popup"]))).toEqual(keysOf(states()));
  });
});

describe("removeShown", () => {
  let tmp: ReturnType<typeof makeTempDir>;
  const json = (name: string) => JSON.parse(readFileSync(path.join(tmp.dir, name), "utf8"));
  beforeEach(() => {
    tmp = makeTempDir();
    writeFile(
      tmp.dir,
      "summary.json",
      JSON.stringify({ results: [{ ...at, ...page("home"), scenarios: { ok: 1 } }] }),
    );
    writeFile(tmp.dir, "states.json", JSON.stringify(states()));
    writeFile(tmp.dir, "scenarios.json", JSON.stringify(scenarios));
  });
  afterEach(() => tmp.cleanup());

  it("is one action to undo", () => {
    const label = "Remove hover · 2 pages";
    expect(removeShown(tmp.dir, { pages: [HOME, ABOUT], variants: ["hover"] })).toBe(label);
    expect(undoState(tmp.dir)).toEqual({ undo: label, redo: null });
    moveStep(tmp.dir, "undo");
    expect(json("states.json")).toEqual(states());
  });

  it("removes a file with nothing left, and the count of its scenarios", () => {
    expect(
      removeShown(tmp.dir, { pages: [HOME, ABOUT], variants: [...VARIANT_KEYS], scenarios: true }),
    ).toBe("Remove all variants, scenarios · 2 pages");
    expect(existsSync(path.join(tmp.dir, "states.json"))).toBe(false);
    expect(existsSync(path.join(tmp.dir, "scenarios.json"))).toBe(false);
    expect(json("summary.json").results[0]).not.toHaveProperty("scenarios");
  });

  it("does nothing when the pages do not show it", () => {
    expect(removeShown(tmp.dir, { pages: [ABOUT, "../x"], variants: ["tooltip"] })).toBeNull();
    expect(undoState(tmp.dir).undo).toBeNull();
  });
});
