import { describe, expect, it } from "vitest";

import { countImages } from "../../../../../src/report/images.js";
import {
  buildCanvas,
  cssSize,
  GAP,
  imageKey,
  layoutSection,
  SECTION_PAD,
  sizeText,
  STATE_SCALE,
  type Column,
  type PageSource,
  type ScenarioSource,
  type SizeOf,
  type StateSource,
} from "../../../../../viewer/src/features/canvas/libs/layout.js";
import { overlaps } from "../../../../../viewer/src/features/canvas/libs/view.js";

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

/** Une seule vue : rien à nommer au-dessus des captures. */
const layoutColumn = (col: Column, x: number, size: SizeOf) =>
  layoutSection([col], x, 0, size, { locale: false, viewport: false });

describe("cssSize", () => {
  it("brings a density 2 capture back to its CSS size", () => {
    expect(cssSize({ width: 2880, height: 1800 }, 2)).toEqual({ width: 1440, height: 900 });
    expect(cssSize({ width: 40, height: 20 })).toEqual({ width: 40, height: 20 });
    expect(cssSize(null, 2)).toBeNull();
    expect(cssSize({ width: 0, height: 10 })).toBeNull();
  });
});

describe("layoutSection, one view", () => {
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

  it("shows a pop-up, which has no rest state, at its own size", () => {
    const window: StateSource = {
      ...state,
      text: "New site",
      shownBy: { text: "New" },
      states: { popup: { file: "states/w-popup.png", width: 480, height: 320 } },
    };
    const { items, labels } = layoutColumn(column({ scenarios: [], states: [window] }), 0, sizeOf);
    const shots = items.filter((i) => i.kind === "state");
    expect(shots).toHaveLength(1);
    expect(shots[0]!.w / shots[0]!.h).toBeCloseTo(1.5);
    expect(labels).toContainEqual(expect.objectContaining({ kind: "s", text: "Pop-up" }));
    expect(labels).toContainEqual(expect.objectContaining({ text: "New site" }));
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
    // Encore en cours : pas un échec.
    const live = layoutColumn(
      column({ scenarios: [{ ...failed, running: true }], states: [] }),
      0,
      sizeOf,
    );
    expect(live.items.some((i) => i.failed)).toBe(false);
    expect(live.labels.some((l) => l.text === "Scenario A")).toBe(true);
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

describe("layoutSection, details", () => {
  const states = (n: number, width = 100): StateSource[] =>
    Array.from({ length: n }, (_, i) => ({
      ...state,
      label: `B${i}`,
      states: { rest: { file: `s/${i}.png`, width, height: 20 } },
    }));

  it("puts elements one after the other, then on a new line", () => {
    const { items } = layoutColumn(column({ scenarios: [], states: states(8) }), 0, () => null);
    const [first, second, ...rest] = items.slice(1);
    expect(second!.y).toBe(first!.y);
    expect(second!.x).toBeGreaterThan(first!.x + first!.w);
    expect(rest.at(-1)!.y).toBeGreaterThan(first!.y);
    expect(Math.max(...items.map((i) => i.x + i.w))).toBeLessThanOrEqual(1440);
  });

  it("keeps large elements at 100 %", () => {
    const { items } = layoutColumn(
      column({ scenarios: [], states: states(1, 900) }),
      0,
      () => null,
    );
    expect(items[1]).toMatchObject({ w: 900, h: 20, scale: 1 });
  });

  it("makes the section wider instead of very tall", () => {
    const few = layoutColumn(column({ scenarios: [], states: states(5) }), 0, () => null);
    const many = layoutColumn(column({ scenarios: [], states: states(2000) }), 0, () => null);
    expect(few.section.w).toBe(1440 + 2 * SECTION_PAD);
    expect(many.section.w).toBeGreaterThan(3 * 1440);
    expect(many.section.h).toBeLessThan(2 * many.section.w);
  });
});

describe("buildCanvas", () => {
  const view = (locale: string, viewport: string, width: number): PageSource => ({
    ...page,
    locale,
    viewport,
    width,
    file: `${locale}/${viewport}.png`,
  });

  it("puts every view of a route in one section: a line per locale, a column per viewport", () => {
    const layout = buildCanvas(
      {
        results: [
          view("en", "mobile", 390),
          view("en", "desktop", 1440),
          view("fr", "tablet", 768),
          view("fr", "mobile", 390),
          view("fr", "desktop", 1440),
        ],
        locales: ["fr", "en"],
      },
      sizeOf,
    )!;
    expect(layout.sections).toHaveLength(1);
    const at = (locale: string, viewport: string) =>
      layout.items.find((i) => i.view.locale === locale && i.view.viewport === viewport)!;
    // Même ligne : fr. Colonnes : desktop, tablet, mobile, même si « en » n'a pas de tablette.
    expect(at("fr", "tablet").y).toBe(at("fr", "desktop").y);
    expect(at("fr", "tablet").x).toBeGreaterThan(at("fr", "desktop").x + 1440);
    expect(at("fr", "mobile").x).toBeGreaterThan(at("fr", "tablet").x + 768);
    expect(at("en", "mobile").x).toBe(at("fr", "mobile").x);
    expect(at("en", "desktop").y).toBeGreaterThan(at("fr", "desktop").y + 900);
    expect(layout.labels.filter((l) => l.kind === "v").map((l) => l.text)).toEqual([
      "desktop · fr",
      "tablet · fr",
      "mobile · fr",
      "desktop · en",
      "mobile · en",
    ]);
  });

  it("names only what changes from one view to the other", () => {
    const names = (results: PageSource[]) =>
      buildCanvas({ results }, sizeOf)!
        .labels.filter((l) => l.kind === "v")
        .map((l) => l.text);
    expect(names([view("fr", "desktop", 1440)])).toEqual([]);
    expect(names([view("fr", "desktop", 1440), view("fr", "mobile", 390)])).toEqual([
      "desktop",
      "mobile",
    ]);
    expect(names([view("en", "desktop", 1440), view("fr", "desktop", 1440)])).toEqual(["en", "fr"]);
  });

  it("puts the scenarios and states below the pages, one band per view", () => {
    const mobile = { ...state, viewport: "mobile" };
    const layout = buildCanvas(
      {
        results: [view("fr", "desktop", 1440), view("fr", "mobile", 390)],
        states: [mobile, state],
      },
      sizeOf,
    )!;
    const [desktop, phone] = ["desktop", "mobile"].map((v) =>
      layout.items.filter((i) => i.kind === "state" && i.view.viewport === v),
    );
    expect(desktop![0]!.y).toBeGreaterThan(900);
    expect(phone![0]!.y).toBeGreaterThan(desktop!.at(-1)!.y);
    expect(layout.labels).toContainEqual(
      expect.objectContaining({ kind: "h", text: "Interaction states", detail: "2" }),
    );
    // Chaque image dit son état, avec son icône.
    const shots = layout.labels.filter((l) => l.kind === "s");
    expect(shots[0]).toMatchObject({ text: "Rest", state: "rest" });
    expect(shots.every((l) => l.state)).toBe(true);
  });

  it("groups the routes by area of the site, single routes together", () => {
    const route = (routeKey: string) => ({ ...page, route: `/${routeKey}`, routeKey });
    const order = ["login", "projects", "projects/new", "admin", "register"];
    const layout = buildCanvas({ results: order.map(route), order }, sizeOf)!;
    expect(layout.labels.filter((l) => l.kind === "g").map((l) => l.text)).toEqual([
      "Other pages",
      "/projects",
    ]);
    expect(layout.sections.map((s) => s.routeKey)).toEqual([
      "login",
      "admin",
      "register",
      "projects",
      "projects/new",
    ]);
    // Pendant une capture : la zone vient des routes prévues, pas de celles déjà capturées.
    const early = buildCanvas({ results: [route("login"), route("projects")], order }, sizeOf)!;
    expect(early.labels.filter((l) => l.kind === "g").map((l) => l.text)).toEqual([
      "Other pages",
      "/projects",
    ]);
  });

  it("never lays one section over another, and keeps them all in the bounds", () => {
    const results = Array.from({ length: 40 }, (_, i) => ({
      ...page,
      route: `/z${i % 3}/${i}`,
      routeKey: `z${i % 3}/${i}`,
      height: 500 + (i % 7) * 900,
    }));
    const { sections, bounds } = buildCanvas({ results }, sizeOf)!;
    expect(sections).toHaveLength(40);
    sections.forEach((a, i) => {
      expect(sections.slice(i + 1).some((b) => overlaps(a, b))).toBe(false);
      expect(a.x).toBeGreaterThanOrEqual(bounds.x);
      expect(a.x + a.w).toBeLessThanOrEqual(bounds.x + bounds.w);
      expect(a.y + a.h).toBeLessThanOrEqual(bounds.y + bounds.h);
    });
    expect(new Set(sections.map((s) => s.y)).size).toBeGreaterThan(1);
  });

  it("gives each capture an id that stays when others arrive", () => {
    const twin = { ...state, states: { hover: { same: true } } };
    const before = buildCanvas({ results: [page], states: [state] }, sizeOf)!;
    const after = buildCanvas(
      { results: [view("en", "desktop", 1440), page], states: [state, twin, twin] },
      sizeOf,
    )!;
    const ids = after.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(before.items.every((i) => ids.includes(i.id))).toBe(true);
  });

  it("puts routes side by side and works without states or scenarios", () => {
    const other = { ...page, route: "/admin", routeKey: "admin", file: null };
    const layout = buildCanvas({ results: [page, other] }, sizeOf)!;
    expect(layout.sections.map((s) => s.route)).toEqual(["/admin", "/comments"]);
    expect(layout.sections[1]!.x).toBeGreaterThan(layout.sections[0]!.x + layout.sections[0]!.w);
    expect(layout.items[0]).toMatchObject({ kind: "page", file: null, placeholder: "No image" });
    expect(layout.bounds.w).toBeGreaterThan(1440 * 2);
  });

  it("follows the capture order: a new route goes to the right, the others stay in place", () => {
    const other = { ...page, route: "/admin", routeKey: "admin" };
    const order = ["comments", "admin"];
    const before = buildCanvas({ results: [page], order }, sizeOf)!;
    const after = buildCanvas({ results: [other, page], order }, sizeOf)!;
    expect(after.sections.map((s) => s.route)).toEqual(["/comments", "/admin"]);
    expect(after.sections[0]).toEqual(before.sections[0]);
  });

  it("keeps the states in capture order", () => {
    const second = { ...state, component: "Avatar", label: "Avatar" };
    const layout = buildCanvas({ states: [state, second] }, sizeOf);
    const rows = layout!.labels.filter((l) => l.kind === "r").map((l) => l.text);
    expect(rows[1]).toContain("Avatar");
  });

  it("puts scenarios and states in the section of their route", () => {
    const layout = buildCanvas({ results: [page], scenarios: [scenario], states: [state] }, sizeOf);
    expect(layout!.sections).toHaveLength(1);
    expect(layout!.items).toHaveLength(6);
    for (const word of ["/comments", "fr", "desktop"])
      expect(layout!.items.every((i) => i.search.includes(word))).toBe(true);
  });

  it("ignores states without a page and returns nothing for an empty report", () => {
    expect(buildCanvas({ states: [{ ...state, page: null }] }, sizeOf)).toBeNull();
    expect(buildCanvas({}, sizeOf)).toBeNull();
  });
});

describe("sizeText", () => {
  it("describes the CSS size, the density and the enlargement", () => {
    expect(sizeText({ w: 80, h: 40, scale: 2, sized: true }, 2)).toBe(
      "40 × 20 px, density 2 (shown at 200 %)",
    );
    expect(sizeText({ w: 1440, h: 900, scale: 1, sized: true }, 1)).toBe("1440 × 900 px");
    expect(sizeText({ w: 1, h: 1, scale: 1, sized: false }, 1)).toBe("unknown");
  });
});

describe("canvas items carry their context", () => {
  it("page, state and scenario items", () => {
    const layout = buildCanvas(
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

  it("shows the page's own capture of the type instead of an Also here row", () => {
    const states = [
      { ...el("Nav", "b", ["a"]), key: "nav" },
      { ...el("Nav", "a", []), key: "nav" },
    ];
    const items = buildCanvas({ results: [pg("a"), pg("b")], states }, () => null)!.items;
    expect(items.filter((i) => i.title === "Nav · Rest").map((i) => i.view.route)).toEqual([
      "/a",
      "/b",
    ]);
    expect(items.some((i) => i.origin !== undefined)).toBe(false);
  });

  it("adds an Also here row in each page of alsoOn, linked to the original", () => {
    // La colonne d'origine (b) est à droite de la colonne « Also here » (a).
    const layout = buildCanvas(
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
    const texts = layout!.labels.map((l) =>
      [`${l.kind}:${l.text}`, l.detail].filter(Boolean).join(" "),
    );
    expect(texts).toContain("h:Also here 1");
    expect(texts).toContain("r:Nav “Nav text”");
    expect(texts).toContain("s:Captured on /b");
    // Une seule rangée : la route « zzz » n'a pas de colonne, l'original n'en a pas.
    expect(items.filter((i) => i.origin !== undefined)).toHaveLength(1);
  });

  it("shows exactly the images that the report counts, each one once", () => {
    const sources = {
      results: [pg("a"), pg("b"), { ...pg("c"), file: null }],
      scenarios: [scenario],
      states: [el("Nav", "b", ["a"]), state],
    };
    const shown = buildCanvas(sources, () => null)!.items.flatMap((i) => i.file ?? []);
    expect(shown).toHaveLength(8);
    expect(new Set(shown).size).toBe(7);
    expect(countImages(sources)).toBe(7);
  });

  it("puts the block below the states, rows in capture order, linked in the same view only", () => {
    const layout = buildCanvas(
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
    const own = layout!.items.find((i) => i.title === "Own · Rest")!;
    const also = layout!.items.filter((i) => i.origin !== undefined);
    // L'élément français n'est rappelé que dans la vue française, vers l'original français.
    expect(also.every((i) => layout!.items[i.origin!]!.view.locale === i.view.locale)).toBe(true);
    expect(also.filter((i) => i.view.locale === "fr").map((i) => i.context.label)).toEqual([
      "Other",
    ]);
    const rows = also.filter((i) => i.view.locale === "en");
    expect(rows.map((i) => i.context.label)).toEqual(["First", "Second"]);
    expect(rows[0]!.y).toBeGreaterThan(own.y);
    expect(rows[1]!.x).toBeGreaterThan(rows[0]!.x);
    const heads = layout!.labels.filter((l) => l.kind === "h").map((l) => `${l.text} ${l.detail}`);
    expect(heads).toEqual(["Interaction states 1", "Also here 3", "Interaction states 3"]);
  });

  it("shows the block alone under the page when the column has no states", () => {
    const res = layoutColumn(
      column({ scenarios: [], states: [], also: [el("Nav", "b", ["comments"])] }),
      0,
      sizeOf,
    );
    expect(res.items.map((i) => i.title)).toEqual(["/comments", "Nav · Also here"]);
    expect(res.items[1]!.y).toBe(900 + GAP.block + GAP.heading + GAP.rowLabel + GAP.shotLabel);
    expect(res.labels.filter((l) => l.kind === "h")).toMatchObject([
      { text: "Also here", detail: "1" },
    ]);
  });
});

describe("refreshed images", () => {
  const layoutOf = (file: string) =>
    buildCanvas(
      {
        results: [
          {
            pageId: "fr/desktop/a",
            route: "/a",
            routeKey: "a",
            locale: "fr",
            viewport: "desktop",
            url: "http://localhost/a",
            file,
          },
        ],
      },
      () => null,
    )!;

  it("keeps the same id for the new image, so the selection stays", () => {
    const [before] = layoutOf("fr/desktop/a.png").items;
    const [after] = layoutOf("_refresh/2026-12-26_2130/fr/desktop/a.png").items;
    expect(after!.id).toBe(before!.id);
    expect(after!.file).toBe("_refresh/2026-12-26_2130/fr/desktop/a.png");
    expect(after!.pageId).toBe("fr/desktop/a");
  });
});

describe("image taken again", () => {
  const build = (p: PageSource, size: SizeOf = () => null) =>
    buildCanvas({ results: [p] }, size)!.items.find((i) => i.kind === "page")!;

  it("carries its date, and follows its new height", () => {
    const first = build({ ...page, capturedAt: "t1" });
    const second = build({ ...page, height: 2000, capturedAt: "t2" });
    expect([first.id, first.capturedAt, first.h]).toEqual([second.id, "t1", 900]);
    expect([second.capturedAt, second.h]).toEqual(["t2", 2000]);
  });

  it("is measured again when the report gives no size", () => {
    const unsized = { ...page, width: null, height: null };
    const measured: SizeOf = (key) =>
      key === imageKey(page.file!, "t1") ? { width: 1440, height: 500 } : null;
    expect(build({ ...unsized, capturedAt: "t1" }, measured)).toMatchObject({
      sized: true,
      h: 500,
    });
    expect(build({ ...unsized, capturedAt: "t2" }, measured).sized).toBe(false);
  });
});
