import { existsSync, readFileSync, statSync, utimesSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  checkSite,
  mergeRefresh,
  mergeScenarios,
  mergeStates,
  refreshJobs,
  restoreStates,
  scenarioLines,
  settleScenarios,
  shownOnDemand,
  stepLabel,
} from "../../../../src/capture/refresh.js";
import type { ScenarioRecord, ScenariosReport } from "../../../../src/report/scenarios-types.js";
import { VARIANT_KEYS, type StatesJson } from "../../../../src/report/states-types.js";
import type { PageResult, Summary } from "../../../../src/report/types.js";
import { makeConfig, makeTempDir, writeFile } from "../../helpers.js";

const page = (routeKey: string, more: Partial<PageResult> = {}) =>
  ({
    route: `/${routeKey}`,
    routeKey,
    locale: "en",
    viewport: "desktop",
    url: `http://app.localhost/${routeKey}`,
    file: `en/desktop/${routeKey}.png`,
    status: 200,
    ok: true,
    loading: false,
    ms: 1,
    ...more,
  }) as PageResult;
const summaryOf = (results: PageResult[]) =>
  ({
    version: 1,
    baseUrl: "http://app.localhost",
    options: {},
    counts: { ok: results.length, failed: 0, loading: 0, skipped: 0 },
    results,
  }) as unknown as Summary;

describe("refreshJobs", () => {
  const personas = [{ id: "admin", label: "Admin" }];

  it("captures again only these pages, with their screen, locale and URL", () => {
    const summary = summaryOf([page("a"), page("b", { viewport: "mobile" })]);
    const config = makeConfig({ baseUrl: "http://localhost:4000", guestRoutes: ["/b"] });
    expect(refreshJobs(summary, ["en/mobile/b", "en/mobile/b"], config)).toEqual({
      jobs: [
        {
          route: "/b",
          routeKey: "b",
          locale: "en",
          viewport: "mobile",
          guest: true,
          url: "http://localhost:4000/b",
        },
      ],
      kept: [],
    });
  });

  it("refuses an unknown page", () => {
    expect(() => refreshJobs(summaryOf([page("a")]), ["en/desktop/z"], makeConfig())).toThrow(
      "Unknown page in this report: en/desktop/z",
    );
  });

  it("keeps the persona, and does not guess when the config lost it", () => {
    const summary = summaryOf([
      page("a", { persona: "admin" }),
      page("b", { persona: "gone" }),
      page("c", { viewport: "watch" }),
      page("d"),
    ]);
    const config = { ...makeConfig(), personas: personas as never };
    const ids = ["admin/en/desktop/a", "gone/en/desktop/b", "en/watch/c", "en/desktop/d"];
    const { jobs, kept } = refreshJobs(summary, ids, config);
    expect(jobs.map((job) => [job.routeKey, job.persona])).toEqual([["a", "admin"]]);
    expect(kept.map((k) => k.id)).toEqual(ids.slice(1));
  });
});

describe("mergeRefresh", () => {
  let tmp: ReturnType<typeof makeTempDir>;
  const from = () => path.join(tmp.dir, "_refresh/one");
  const json = (dir: string, name: string, data: unknown) =>
    writeFile(dir, name, JSON.stringify(data));
  const read = (name: string) => JSON.parse(readFileSync(path.join(tmp.dir, name), "utf8"));
  beforeEach(() => {
    tmp = makeTempDir();
    json(tmp.dir, "summary.json", summaryOf([page("a"), page("b")]));
    writeFile(tmp.dir, "en/desktop/a.png", "old");
  });
  afterEach(() => tmp.cleanup());

  it("points the page to its new image, and leaves the old file and the other pages", () => {
    json(from(), "summary.json", summaryOf([page("a", { ms: 9 })]));
    expect(mergeRefresh(tmp.dir, from())).toEqual({ refreshed: ["en/desktop/a"], kept: [] });
    const [a, b] = read("summary.json").results;
    expect(a).toMatchObject({ file: "_refresh/one/en/desktop/a.png", ms: 9 });
    expect(a.refreshedAt).toEqual(expect.any(String));
    expect(b).toEqual(page("b"));
    expect(readFileSync(path.join(tmp.dir, "en/desktop/a.png"), "utf8")).toBe("old");
  });

  it("keeps a good image when the new one failed, and says why", () => {
    json(
      from(),
      "summary.json",
      summaryOf([
        page("a", { file: null, ok: false, error: "refused" }),
        page("b", { ok: false, status: 500, warnings: ["empty page"] }),
      ]),
    );
    expect(mergeRefresh(tmp.dir, from())).toEqual({
      refreshed: [],
      kept: [
        { id: "en/desktop/a", reason: "refused" },
        { id: "en/desktop/b", reason: "HTTP 500" },
      ],
    });
    expect(read("summary.json").results).toEqual([page("a"), page("b")]);
  });

  it("updates the fingerprint of the refreshed page only", () => {
    const sources = (hash: string, keys: string[]) => ({
      version: 1,
      root: "..",
      appDir: "app",
      files: [["x.ts", hash]],
      sets: [[0]],
      pages: Object.fromEntries(
        keys.map((key) => [`en/desktop/${key}`, { route: `/${key}`, locale: "en", set: 0 }]),
      ),
    });
    json(tmp.dir, "sources.json", sources("old", ["a", "b"]));
    json(from(), "summary.json", summaryOf([page("a")]));
    json(from(), "sources.json", sources("new", ["a"]));
    mergeRefresh(tmp.dir, from());
    const { files, sets, pages } = read("sources.json");
    const hashOf = (id: string) => files[sets[pages[id].set][0]][1];
    expect(hashOf("en/desktop/a")).toBe("new");
    expect(hashOf("en/desktop/b")).toBe("old");
  });

  it("replaces the states and scenarios of the refreshed page only", () => {
    const state = (key: string, label: string) => ({
      key: label,
      label,
      component: "button",
      locale: "en",
      viewport: "desktop",
      page: { route: `/${key}`, routeKey: key },
      alsoOn: [],
      states: { rest: { file: `states/${label}.png` } },
    });
    const scenario = (key: string, name: string) => ({
      ...page(key),
      name,
      title: name,
      status: "ok",
      steps: [{ file: `scenarios/${name}.png` }],
    });
    json(tmp.dir, "states.json", {
      items: [state("a", "old-a"), state("b", "old-b")],
      pages: [],
    });
    json(tmp.dir, "scenarios.json", { scenarios: [scenario("a", "s-a"), scenario("b", "s-b")] });
    json(from(), "summary.json", summaryOf([page("a")]));
    json(from(), "states.json", { items: [state("a", "new-a")], pages: [] });
    json(from(), "scenarios.json", { scenarios: [scenario("a", "s-a")] });
    mergeRefresh(tmp.dir, from());
    const files = read("states.json").items.map(
      (i: ReturnType<typeof state>) => i.states.rest.file,
    );
    expect(files.sort()).toEqual(["_refresh/one/states/new-a.png", "states/old-b.png"]);
    const steps = read("scenarios.json").scenarios.map(
      (s: ReturnType<typeof scenario>) => s.steps[0]!.file,
    );
    expect(steps.sort()).toEqual(["_refresh/one/scenarios/s-a.png", "scenarios/s-b.png"]);
  });

  describe("variants of a page", () => {
    const item = (key: string, routeKey: string, states: object, more: object = {}) => ({
      key,
      label: key,
      component: "button",
      locale: "en",
      viewport: "desktop",
      page: { route: `/${routeKey}`, routeKey },
      occurrences: 1,
      alsoOn: [],
      states,
      ...more,
    });
    const shot = (file: string) => ({ file });
    const note = { captured: 1, duplicates: 0, truncated: false, ms: 1 };
    const merge = () => mergeRefresh(tmp.dir, from(), new Set(), undefined, true);

    it("adds them to a report captured without states, and keeps the scenarios note", () => {
      const scenarios = { scenarios: 1, ok: 1, captures: 1, blocked: 0, ms: 1 };
      json(tmp.dir, "summary.json", summaryOf([page("a", { scenarios }), page("b")]));
      json(from(), "summary.json", summaryOf([page("a", { states: note })]));
      const states = { rest: shot("r.png"), hover: shot("h.png") };
      json(from(), "states.json", {
        items: [item("k", "a", states, { variants: true })],
        pages: [],
      });
      expect(merge().refreshed).toEqual(["en/desktop/a"]);
      expect(read("states.json").items).toEqual([
        item(
          "k",
          "a",
          { rest: shot("_refresh/one/r.png"), hover: shot("_refresh/one/h.png") },
          { variants: true },
        ),
      ]);
      expect(read("summary.json").results[0]).toMatchObject({ scenarios, states: note });
    });

    it("keeps the code of the older states, and adds the files loaded by the new ones", () => {
      const sources = (...files: Array<[string, string]>) => ({
        version: 1,
        root: "..",
        appDir: "app",
        files,
        sets: [files.map((_, i) => i)],
        pages: { "en/desktop/a": { route: "/a", locale: "en", set: 0 } },
      });
      const run = (older: object[]) => {
        json(tmp.dir, "states.json", { items: older, pages: [] });
        json(tmp.dir, "sources.json", sources(["page.tsx", "old"]));
        json(from(), "summary.json", summaryOf([page("a", { states: note })]));
        json(from(), "sources.json", sources(["page.tsx", "new"], ["menu.tsx", "1"]));
        merge();
        return read("sources.json").files;
      };
      expect(run([item("k", "a", { rest: shot("r.png") })])).toEqual([
        ["page.tsx", "old"],
        ["menu.tsx", "1"],
      ]);
      // Premiers états de la page : toutes ses images viennent d'être prises.
      expect(run([])).toEqual([
        ["page.tsx", "new"],
        ["menu.tsx", "1"],
      ]);
    });

    it("takes the text of the element again, with its new rest image", () => {
      const old = item("k", "a", { rest: shot("r.png") }, { text: "minus" });
      json(tmp.dir, "states.json", { items: [old], pages: [] });
      json(from(), "summary.json", summaryOf([page("a", { states: note })]));
      const states = { rest: shot("r.png"), checked: shot("c.png") };
      json(from(), "states.json", { items: [item("k", "a", states, { text: "" })], pages: [] });
      merge();
      expect(read("states.json").items).toMatchObject([{ key: "k", text: "" }]);
    });

    it("keeps the other states of the page, and every element of the other pages", () => {
      const other = item("k", "b", { rest: shot("b.png") }, { alsoOn: ["a"] });
      const mine = item("own", "a", {
        rest: shot("r.png"),
        focus: shot("f.png"),
        open: shot("o.png"),
      });
      const untouched = item("still", "a", { rest: shot("s.png") });
      const bilan = { route: "/a", routeKey: "a", locale: "en", viewport: "desktop", ms: 5 };
      json(tmp.dir, "states.json", {
        items: [other, mine, untouched],
        pages: [{ ...bilan, captured: 2, truncated: false }],
      });
      json(from(), "summary.json", summaryOf([page("a", { states: note })]));
      json(from(), "states.json", {
        items: [
          item("k", "a", { hover: shot("h.png") }, { variants: true }),
          item(
            "own",
            "a",
            { rest: shot("r2.png"), hover: { same: true }, open: { note: "click failed" } },
            { variants: true },
          ),
        ],
        pages: [{ ...bilan, captured: 2, truncated: true, ms: 1 }],
      });
      merge();
      const data = read("states.json");
      expect(data.items).toEqual([
        other,
        {
          ...mine,
          states: {
            rest: shot("_refresh/one/r2.png"),
            focus: shot("f.png"),
            open: shot("o.png"),
            hover: { same: true },
          },
        },
        untouched,
        item("k", "a", { hover: shot("_refresh/one/h.png") }, { variants: true }),
      ]);
      expect(data.pages).toEqual([{ ...bilan, captured: 3, truncated: true }]);
    });

    describe("while their page is still being captured", () => {
      const live = (...items: object[]) => ({ items, pages: [] }) as unknown as StatesJson;
      const waiting = new Set(["en/desktop/a"]);
      const add = (states: StatesJson, only = true) =>
        mergeStates(tmp.dir, from(), states, waiting, only);
      const rest = shot("r.png");
      const older = item("own", "a", { rest: shot("old-r.png"), focus: shot("old-f.png") });
      const other = item("k", "b", { rest: shot("b.png") });

      it("shows each element as soon as it has one of the chosen states", () => {
        json(tmp.dir, "states.json", live(other, older));
        const summary = path.join(tmp.dir, "summary.json");
        utimesSync(summary, 1, 1);
        // Encore au repos, ou d'une page qui n'est pas en cours : rien à montrer.
        expect(add(live(item("own", "a", { rest }), item("z", "b", { hover: rest })))).toBe(false);
        expect(statSync(summary).mtimeMs).toBe(1000);

        const states = live(item("own", "a", { rest, hover: shot("h.png") }));
        expect(add(states)).toBe(true);
        expect(read("states.json").items).toEqual([
          other,
          item("own", "a", {
            rest: shot("_refresh/one/r.png"),
            focus: shot("old-f.png"),
            hover: shot("_refresh/one/h.png"),
          }),
        ]);
        // La galerie relit le rapport quand ce fichier change.
        expect(statSync(summary).mtimeMs).toBeGreaterThan(1000);
        expect(add(states)).toBe(false);
      });

      it("shows an element at rest when all the states are captured again", () => {
        expect(add(live(item("own", "a", { rest })), false)).toBe(true);
        expect(read("states.json").items).toHaveLength(1);
      });

      it("ends with the same report as a page added at once", () => {
        json(tmp.dir, "states.json", live(other, older));
        const before = read("states.json");
        const done = live(item("own", "a", { rest, hover: shot("h.png") }));
        json(from(), "summary.json", summaryOf([page("a", { states: note })]));
        json(from(), "states.json", done);
        merge();
        const expected = read("states.json");
        json(tmp.dir, "states.json", before);
        add(done);
        mergeRefresh(tmp.dir, from(), new Set(), undefined, true, before);
        expect(read("states.json")).toEqual(expected);
      });

      it("takes them back when the page is refused at the end", () => {
        const before = live(other, older);
        json(tmp.dir, "states.json", before);
        add(live(item("own", "a", { hover: rest }), item("new", "a", { hover: rest })));
        expect(read("states.json").items).toHaveLength(3);
        restoreStates(tmp.dir, before, new Set());
        expect(read("states.json").items).toHaveLength(3);
        restoreStates(tmp.dir, before, waiting);
        expect(read("states.json").items).toEqual([other, older]);
      });

      it("removes states.json when the report had none", () => {
        add(live(item("new", "a", { hover: rest })));
        restoreStates(tmp.dir, null, waiting);
        expect(existsSync(path.join(tmp.dir, "states.json"))).toBe(false);
      });
    });

    it("leaves the page as it was when its states could not be captured", () => {
      json(from(), "summary.json", summaryOf([page("a", { states: { error: "crashed" } })]));
      expect(merge()).toEqual({
        refreshed: [],
        kept: [{ id: "en/desktop/a", reason: "variants not captured: crashed" }],
      });
      json(from(), "summary.json", summaryOf([page("a")]));
      expect(merge().kept[0]!.reason).toContain("the page was not ready");
      expect(read("summary.json").results).toEqual([page("a"), page("b")]);
    });

    it("does not lose them when another page is captured again", () => {
      const variant = item("k", "a", { hover: shot("h.png") }, { variants: true });
      json(tmp.dir, "states.json", {
        items: [variant, item("k", "b", { rest: shot("b.png") })],
        pages: [],
      });
      json(from(), "summary.json", summaryOf([page("b")]));
      json(from(), "states.json", {
        items: [variant, item("k", "b", { rest: shot("b2.png") })],
        pages: [],
      });
      mergeRefresh(tmp.dir, from());
      expect(read("states.json").items).toEqual([
        variant,
        item("k", "b", { rest: shot("_refresh/one/b2.png") }),
      ]);
    });
  });

  describe("scenarios, step by step", () => {
    const steps = (dir: string, names: string[]) =>
      names.map((name) => ({ action: "capture", status: "ok", name, file: `${dir}/${name}.png` }));
    const scenario = (routeKey: string, name: string, shots: object[], more: object = {}) =>
      ({
        route: `/${routeKey}`,
        routeKey,
        locale: "en",
        viewport: "desktop",
        name,
        status: "ok",
        steps: shots,
        ...more,
      }) as unknown as ScenarioRecord;
    const report = (...scenarios: ScenarioRecord[]): ScenariosReport => ({ version: 1, scenarios });
    const running = { status: "failed", running: true };
    const waiting = new Set(["en/desktop/a"]);
    const before = report(
      scenario("a", "one", steps("old", ["x", "y"])),
      scenario("b", "one", steps("old", ["x"])),
      scenario("a", "two", steps("old", ["x"])),
    );
    const files = () =>
      read("scenarios.json").scenarios.map((s: ScenarioRecord) => s.steps.map((step) => step.file));
    const at = "_refresh/one/new";
    const note = { scenarios: 2, ok: 2, captures: 3, blocked: 0, ms: 1 };
    beforeEach(() => json(tmp.dir, "scenarios.json", before));

    it("shows each image in the place of the old one, and tells the gallery", () => {
      const summary = path.join(tmp.dir, "summary.json");
      utimesSync(summary, 1, 1);
      const live = report(scenario("a", "one", steps("new", ["x"]), running));
      mergeScenarios(tmp.dir, from(), live, waiting, before);
      expect(files()).toEqual([[`${at}/x.png`, "old/y.png"], ["old/x.png"], ["old/x.png"]]);
      expect(statSync(summary).mtimeMs).toBeGreaterThan(1000);
    });

    it("writes only for a new image or the end of a scenario of a waiting page", () => {
      const lines = (s: ScenarioRecord) => scenarioLines(report(s), waiting);
      expect(lines(scenario("a", "one", [], running))).toEqual([]);
      expect(lines(scenario("b", "one", steps("new", ["x"])))).toEqual([]);
      const first = lines(scenario("a", "one", steps("new", ["x"]), running));
      const last = lines(scenario("a", "one", steps("new", ["x"])));
      expect(first).toHaveLength(1);
      expect(last).not.toEqual(first);
    });

    it("gives back every old image of a scenario cut in the middle, and keeps a finished one", () => {
      const live = report(
        scenario("a", "one", steps("new", ["x", "y"])),
        scenario("a", "two", steps("new", ["x", "z"]), running),
        scenario("a", "three", steps("new", ["x"]), running),
      );
      mergeScenarios(tmp.dir, from(), live, waiting, before);
      expect(files()).toHaveLength(4);
      expect(settleScenarios(tmp.dir, before, new Set())).toBe(true);
      expect(files()).toEqual([[`${at}/x.png`, `${at}/y.png`], ["old/x.png"], ["old/x.png"]]);
      // Page refusée : tout revient, le rapport est comme avant.
      expect(settleScenarios(tmp.dir, before, waiting)).toBe(false);
      expect(read("scenarios.json")).toEqual(before);
    });

    it("ends with the steps of today when their number changed", () => {
      const done = report(
        scenario("a", "one", steps("new", ["y", "z"])),
        scenario("a", "two", steps("new", ["x"])),
      );
      const live = report(scenario("a", "one", steps("new", ["y", "z"]), running));
      mergeScenarios(tmp.dir, from(), live, waiting, before);
      json(from(), "summary.json", summaryOf([page("a", { scenarios: note })]));
      json(from(), "scenarios.json", done);
      mergeRefresh(tmp.dir, from(), new Set(), undefined, false, null, before);
      expect(files()).toEqual([["old/x.png"], [`${at}/y.png`, `${at}/z.png`], [`${at}/x.png`]]);
      expect(read("scenarios.json").scenarios.some((s: ScenarioRecord) => s.running)).toBe(false);
    });

    it("keeps the old images of a failed scenario, and the scenarios that did not play", () => {
      const failed = scenario("a", "one", steps("new", ["x"]), { status: "failed", error: "boom" });
      json(from(), "summary.json", summaryOf([page("a", { scenarios: { error: "crashed" } })]));
      json(from(), "scenarios.json", report(failed));
      mergeRefresh(tmp.dir, from());
      expect(files()).toEqual([["old/x.png"], ["old/x.png", "old/y.png"], ["old/x.png"]]);
      expect(read("scenarios.json").scenarios[1]).toMatchObject({
        status: "failed",
        error: "Previous images kept: boom",
      });
      // Bilan présent : un scénario absent n'est plus dans la config.
      json(tmp.dir, "scenarios.json", before);
      json(from(), "summary.json", summaryOf([page("a", { scenarios: note })]));
      mergeRefresh(tmp.dir, from());
      expect(files()).toHaveLength(2);
    });
  });

  it("takes the finished pages of a running refresh, then only the others", () => {
    const live = (results: PageResult[]) => ({ "summary.json": summaryOf(results) });
    const files = () => read("summary.json").results.map((r: PageResult) => r.file);
    // Fichiers pas encore écrits : les données viennent de la capture elle-même.
    const first = mergeRefresh(tmp.dir, from(), new Set(), live([page("a", { ms: 9 })]));
    expect(first).toEqual({ refreshed: ["en/desktop/a"], kept: [] });
    expect(files()).toEqual(["_refresh/one/en/desktop/a.png", "en/desktop/b.png"]);
    const a = read("summary.json").results[0];

    json(from(), "summary.json", summaryOf([page("a", { ms: 9 }), page("b")]));
    const last = mergeRefresh(tmp.dir, from(), new Set(first.refreshed));
    expect(last).toEqual({ refreshed: ["en/desktop/b"], kept: [] });
    expect(files()).toEqual(["_refresh/one/en/desktop/a.png", "_refresh/one/en/desktop/b.png"]);
    expect(read("summary.json").results[0]).toEqual(a);
  });

  it("changes nothing when the refresh wrote no summary", () => {
    expect(mergeRefresh(tmp.dir, from())).toEqual({ refreshed: [], kept: [] });
    expect(existsSync(path.join(tmp.dir, "sources.json"))).toBe(false);
  });
});

describe("stepLabel", () => {
  it("names the action to undo", () => {
    expect(stepLabel(1)).toBe("Capture again · 1 page");
    expect(stepLabel(3, ["hover", "focus"])).toBe("Variants (hover, focus) · 3 pages");
    expect(stepLabel(2, [...VARIANT_KEYS])).toBe("All variants · 2 pages");
  });
});

describe("shownOnDemand", () => {
  it("keeps the variants that --states does not take, page by page", () => {
    const item = (routeKey: string, states: object) => ({
      ...{ locale: "en", viewport: "desktop", page: { routeKey } },
      states,
    });
    const image = { file: "a.png" };
    const states = {
      items: [
        item("home", { rest: image, hover: image, checked: image }),
        item("home", { popup: image }),
        item("about", { rest: image, hover: image, checked: { note: "Disabled" } }),
      ],
    } as unknown as StatesJson;
    expect(shownOnDemand(states)).toEqual({ "en/desktop/home": ["checked", "popup"] });
    expect(shownOnDemand(null)).toEqual({});
  });
});

describe("checkSite", () => {
  it("says to start a stopped site, and accepts any answer", async () => {
    const server = http.createServer((_, res) => res.writeHead(500).end());
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    await expect(checkSite(url)).resolves.toBeUndefined();
    await new Promise((resolve) => server.close(resolve));
    await expect(checkSite(url)).rejects.toThrow("does not answer: start the site");
  });
});
