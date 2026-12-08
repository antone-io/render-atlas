import { describe, expect, it } from "vitest";

import {
  buildCanvasData,
  cssSize,
  fileUrl,
  GAP,
  layoutColumn,
  sizeText,
  STATE_SCALE,
  type Column,
  type PageSource,
  type ScenarioSource,
  type StateSource,
} from "../../../../../viewer/src/features/canvas/libs/layout.js";

const SIZES: Record<string, { width: number; height: number }> = {
  "scenarios/a-1.png": { width: 400, height: 200 },
  "scenarios/a-2.png": { width: 300, height: 250 },
  "states/b-rest.png": { width: 40, height: 20 },
  "states/b-focus.png": { width: 40, height: 20 },
};
const sizeOf = (f: string) => SIZES[f] ?? null;

const page: PageSource = {
  route: "/comments",
  routeKey: "comments",
  locale: "fr",
  viewport: "desktop",
  url: "http://x/annotations",
  file: "fr/desktop/comments.png",
  width: 1440,
  height: 900,
};
const scenario: ScenarioSource = {
  route: "/comments",
  routeKey: "comments",
  locale: "fr",
  viewport: "desktop",
  name: "a",
  title: "Scenario A",
  status: "ok",
  steps: [
    { action: "click", label: "click", status: "ok" },
    { action: "capture", label: "capture 1", name: "one", status: "ok", file: "scenarios/a-1.png" },
    { action: "capture", label: "capture 2", name: "two", status: "ok", file: "scenarios/a-2.png" },
  ],
};
const state: StateSource = {
  label: "Button",
  component: "Button",
  text: "New",
  locale: "fr",
  viewport: "desktop",
  page: { route: "/comments", routeKey: "comments", url: "http://x/annotations" },
  alsoOn: [],
  states: {
    rest: { file: "states/b-rest.png" },
    hover: { same: true },
    focus: { file: "states/b-focus.png" },
  },
};
const column = (extra: Partial<Column> = {}): Column => ({
  route: page.route,
  routeKey: page.routeKey,
  url: page.url,
  locale: page.locale,
  viewport: page.viewport,
  page,
  scenarios: [scenario],
  states: [state],
  ...extra,
});

describe("cssSize", () => {
  it("brings a density 2 capture back to its CSS size", () => {
    expect(cssSize({ width: 2880, height: 1800 }, 2)).toEqual({ width: 1440, height: 900 });
    expect(cssSize({ width: 40, height: 20 })).toEqual({ width: 40, height: 20 });
    expect(cssSize(null, 2)).toBeNull();
    expect(cssSize({ width: 0, height: 10 })).toBeNull();
  });
});

describe("layoutColumn", () => {
  it("puts the page, then scenarios, then states, from top to bottom", () => {
    const { items } = layoutColumn(column(), 0, sizeOf);
    expect(items.map((i) => i.kind)).toEqual([
      "page",
      "scenario",
      "scenario",
      "state",
      "state",
      "state",
    ]);
    expect(items[0]).toMatchObject({ x: 0, y: 0, w: 1440, h: 900, sized: true });
    expect(items[1]!.y).toBeGreaterThan(900 + GAP.block);
    expect(items[3]!.y).toBeGreaterThan(items[1]!.y + 250);
  });

  it("takes the page size from summary.json, not from the measured image", () => {
    const { items } = layoutColumn(column({ scenarios: [], states: [] }), 0, () => ({
      width: 10,
      height: 10,
    }));
    expect(items[0]).toMatchObject({ w: 1440, h: 900 });
  });

  it("lines up the captures of a row side by side, in order", () => {
    const { items } = layoutColumn(column(), 0, sizeOf);
    const [a, b] = items.filter((i) => i.kind === "scenario");
    expect(a!.y).toBe(b!.y);
    expect(b!.x).toBe(a!.x + a!.w + GAP.shot);
    expect(a!.title).toContain("one");
  });

  it("enlarges states and keeps an empty cell the size of the rest state", () => {
    const states = layoutColumn(column(), 0, sizeOf).items.filter((i) => i.kind === "state");
    expect(states[0]).toMatchObject({ w: 40 * STATE_SCALE, h: 20 * STATE_SCALE });
    expect(states[1]).toMatchObject({
      file: null,
      placeholder: "No visual change",
      w: 80,
      h: 40,
      sized: true,
    });
  });

  it("uses the size given by the JSON before the measured size", () => {
    const sized: ScenarioSource = {
      ...scenario,
      steps: [{ name: "one", file: "scenarios/a-1.png", width: 500, height: 100 }],
    };
    const [item] = layoutColumn(
      column({ page: null, scenarios: [sized], states: [] }),
      0,
      sizeOf,
    ).items;
    expect(item).toMatchObject({ w: 500, h: 100, sized: true });
  });

  it("keeps a fallback size until the image is measured, then lays out again", () => {
    const before = layoutColumn(
      column({ page: { ...page, width: null, height: null } }),
      0,
      () => null,
    ).items;
    expect(before[0]).toMatchObject({ w: 1440, h: 900, sized: false });
    expect(before[1]).toMatchObject({ w: 320, h: 200, sized: false });
    const after = layoutColumn(column(), 0, sizeOf).items;
    expect(after[1]).toMatchObject({ w: 400, h: 200, sized: true });
    expect(after[3]!.y).not.toBe(before[3]!.y);
  });

  it("marks the captures of a failed scenario", () => {
    const failed = { ...scenario, status: "failed", error: "boom" };
    const { items, labels } = layoutColumn(column({ scenarios: [failed], states: [] }), 0, sizeOf);
    expect(items.filter((i) => i.kind === "scenario").every((i) => i.failed)).toBe(true);
    expect(labels.some((l) => l.text === "Scenario A (failed)")).toBe(true);
  });

  it("puts the route title above the section frame", () => {
    const { labels, section, width } = layoutColumn(column(), 100, sizeOf);
    const title = labels.find((l) => l.kind === "t");
    expect(title?.text).toBe("/comments");
    expect(title!.y).toBeLessThan(section.y);
    expect(section.x).toBeLessThan(100);
    expect(section.w).toBeGreaterThan(width);
    expect(labels.every((l) => l.w > 0)).toBe(true);
  });
});

describe("buildCanvasData", () => {
  it("makes one layout per locale and viewport, in locale order", () => {
    const en = { ...page, locale: "en", url: "http://x/en/comments" };
    const mobile = { ...page, viewport: "mobile" };
    const layouts = buildCanvasData({ results: [mobile, en, page], locales: ["fr", "en"] }, sizeOf);
    expect(layouts.map((l) => [l.locale, l.viewport])).toEqual([
      ["fr", "desktop"],
      ["fr", "mobile"],
      ["en", "desktop"],
    ]);
  });

  it("puts routes side by side and works without states or scenarios", () => {
    const other = { ...page, route: "/admin", routeKey: "admin", file: null };
    const [layout] = buildCanvasData({ results: [page, other] }, sizeOf);
    expect(layout!.sections.map((s) => s.route)).toEqual(["/admin", "/comments"]);
    expect(layout!.sections[1]!.x).toBeGreaterThan(layout!.sections[0]!.x + layout!.sections[0]!.w);
    expect(layout!.items[0]).toMatchObject({ kind: "page", file: null, placeholder: "No image" });
    expect(layout!.bounds.w).toBeGreaterThan(1440 * 2);
  });

  it("follows the capture order: a new route goes to the right, the others stay in place", () => {
    const other = { ...page, route: "/admin", routeKey: "admin" };
    const before = buildCanvasData({ results: [page], order: ["comments", "admin"] }, sizeOf)[0]!;
    const after = buildCanvasData(
      { results: [other, page], order: ["comments", "admin"] },
      sizeOf,
    )[0]!;
    expect(after.sections.map((s) => s.route)).toEqual(["/comments", "/admin"]);
    expect(after.sections[0]).toEqual(before.sections[0]);
  });

  it("keeps the states in capture order: a new state goes below the others", () => {
    const second = { ...state, component: "Avatar", label: "Avatar" };
    const [layout] = buildCanvasData({ states: [state, second] }, sizeOf);
    const rows = layout!.labels.filter((l) => l.kind === "r").map((l) => l.text);
    expect(rows[1]).toContain("Avatar");
  });

  it("puts scenarios and states in the column of their route", () => {
    const [layout] = buildCanvasData(
      { results: [page], scenarios: [scenario], states: [state] },
      sizeOf,
    );
    expect(layout!.sections).toHaveLength(1);
    expect(layout!.items).toHaveLength(6);
    expect(layout!.items.every((i) => i.search.includes("/comments"))).toBe(true);
  });

  it("ignores states without a page and returns nothing for an empty report", () => {
    expect(buildCanvasData({ states: [{ ...state, page: null }] }, sizeOf)).toEqual([]);
    expect(buildCanvasData({}, sizeOf)).toEqual([]);
  });
});

describe("sizeText and fileUrl", () => {
  it("describes the CSS size, the density and the enlargement", () => {
    expect(sizeText({ w: 80, h: 40, scale: 2, sized: true }, 2)).toBe(
      "40 × 20 px, density 2 (shown at 200 %)",
    );
    expect(sizeText({ w: 1440, h: 900, scale: 1, sized: true }, 1)).toBe("1440 × 900 px");
    expect(sizeText({ w: 1, h: 1, scale: 1, sized: false }, 1)).toBe("unknown");
  });

  it("serves report files under /atlas/ with each segment encoded", () => {
    expect(fileUrl("fr/desktop/a b#1.png")).toBe("/atlas/fr/desktop/a%20b%231.png");
  });
});

describe("canvas items carry their context", () => {
  it("page, state and scenario items", () => {
    const [layout] = buildCanvasData(
      {
        results: [
          {
            route: "/p",
            routeKey: "p",
            locale: "en",
            viewport: "desktop",
            url: "http://localhost/p",
            file: "en/desktop/p.png",
            width: 100,
            height: 100,
            ok: false,
            status: 500,
            warnings: ["slow"],
          },
        ],
        states: [
          {
            label: "Save",
            component: "SaveButton",
            text: "Save",
            locale: "en",
            viewport: "desktop",
            page: { route: "/p", routeKey: "p", url: "http://localhost/p" },
            states: { rest: { file: "s/rest.png", width: 10, height: 10 }, hover: { same: true } },
          },
        ],
        scenarios: [
          {
            route: "/p",
            routeKey: "p",
            locale: "en",
            viewport: "desktop",
            name: "open",
            title: "Open",
            status: "ok",
            steps: [{ name: "Opened", file: "sc/1.png", width: 10, height: 10 }],
          },
        ],
      },
      () => null,
    );
    const ctx = layout!.items.map((i) => i.context);
    expect(ctx[0]).toMatchObject({
      kind: "page",
      route: "/p",
      status: "failed (HTTP 500)",
      warnings: ["slow"],
    });
    expect(ctx.find((c) => c.kind === "scenario")).toMatchObject({
      scenario: "Open",
      step: "Opened",
      status: "ok",
    });
    const states = ctx.filter((c) => c.kind === "state");
    expect(states[0]).toMatchObject({ state: "Rest", component: "SaveButton", file: "s/rest.png" });
    expect(states[1]).toMatchObject({ state: "Hover", file: null, warnings: ["No visual change"] });
  });
});

describe("also here: elements captured on another page", () => {
  const pg = (routeKey: string, locale = "en"): PageSource => ({
    route: `/${routeKey}`,
    routeKey,
    locale,
    viewport: "desktop",
    url: `http://localhost/${routeKey}`,
    file: `${locale}/desktop/${routeKey}.png`,
    width: 100,
    height: 100,
  });
  const el = (label: string, routeKey: string, alsoOn: string[]): StateSource => ({
    label,
    component: label,
    text: `${label} text`,
    locale: "en",
    viewport: "desktop",
    page: { route: `/${routeKey}`, routeKey, url: `http://localhost/${routeKey}` },
    alsoOn,
    states: {
      rest: { file: `s/${label}-rest.png`, width: 30, height: 10 },
      hover: { same: true },
    },
  });

  it("adds an Also here row in each page of alsoOn, linked to the original", () => {
    // La colonne d'origine (b) est à droite de la colonne « Also here » (a).
    const [layout] = buildCanvasData(
      {
        results: [pg("a"), pg("b")],
        states: [el("Nav", "b", ["a", "zzz"])],
        order: ["a", "b"],
      },
      () => null,
    );
    const items = layout!.items;
    const also = items.find((i) => i.origin !== undefined)!;
    expect(also).toMatchObject({
      kind: "state",
      file: "s/Nav-rest.png",
      w: 30 * STATE_SCALE,
      h: 10 * STATE_SCALE,
      title: "Nav · Also here",
    });
    expect(also.info).toContainEqual(["Captured on", "/b"]);
    expect(also.info).toContainEqual(["Route", "/a"]);
    // L'original : la case de repos, dans la colonne b.
    const origin = items[also.origin!]!;
    expect(origin).toMatchObject({ title: "Nav · Rest", file: "s/Nav-rest.png" });
    expect(origin.x).toBeGreaterThan(also.x);
    // Menu « Copy context » : l'original, avec la page d'ici en note.
    expect(also.context).toMatchObject({
      kind: "state",
      route: "/b",
      state: "Rest",
      label: "Nav",
      warnings: ["Also on: /a"],
    });
    const texts = layout!.labels.map((l) => `${l.kind}:${l.text}`);
    expect(texts).toContain("h:Also here (1)");
    expect(texts).toContain("r:Nav · “Nav text”");
    expect(texts).toContain("s:Captured on /b");
    // Une seule rangée : la route « zzz » n'a pas de colonne, l'original n'en a pas.
    expect(items.filter((i) => i.origin !== undefined)).toHaveLength(1);
  });

  it("puts the block below the states, rows in capture order, same locale and viewport only", () => {
    const [en] = buildCanvasData(
      {
        results: [pg("a"), pg("b"), pg("a", "fr")],
        states: [
          el("Own", "a", []),
          el("First", "b", ["a"]),
          { ...el("Other", "b", ["a"]), locale: "fr" },
          el("Second", "b", ["a", "a"]),
        ],
        order: ["a", "b"],
      },
      () => null,
    );
    const own = en!.items.find((i) => i.title === "Own · Rest")!;
    const rows = en!.items.filter((i) => i.origin !== undefined);
    expect(rows.map((i) => i.context.label)).toEqual(["First", "Second"]);
    expect(rows[0]!.y).toBeGreaterThan(own.y);
    expect(rows[1]!.y).toBeGreaterThan(rows[0]!.y);
    const heads = en!.labels.filter((l) => l.kind === "h").map((l) => l.text);
    expect(heads).toEqual(["Interaction states (1)", "Also here (2)", "Interaction states (2)"]);
  });

  it("shows the block alone under the page when the column has no states", () => {
    const res = layoutColumn(
      column({ scenarios: [], states: [], also: [el("Nav", "b", ["comments"])] }),
      0,
      sizeOf,
    );
    expect(res.items.map((i) => i.title)).toEqual(["/comments", "Nav · Also here"]);
    expect(res.items[1]!.y).toBe(900 + GAP.block + GAP.heading + GAP.rowLabel + GAP.shotLabel);
    expect(res.labels.filter((l) => l.kind === "h").map((l) => l.text)).toEqual(["Also here (1)"]);
  });
});
