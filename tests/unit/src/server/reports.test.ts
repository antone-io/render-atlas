import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  findLatestReport,
  findReport,
  isReport,
  listReports,
  reportHistory,
} from "../../../../src/server/reports.js";
import { makeTempDir, writeFile } from "../../helpers.js";

const tmp = makeTempDir();
afterAll(() => tmp.cleanup());

const atlasData = (data: unknown) => `window.__ATLAS_DATA__ = ${JSON.stringify(data)};\n`;

describe("listReports", () => {
  const outDir = path.join(tmp.dir, "list");
  writeFile(
    outDir,
    "2026-12-05_2130_refonte/summary.json",
    JSON.stringify({
      version: 1,
      name: "Refonte",
      startedAt: "2026-12-05T20:30:10.000Z",
      options: { viewports: ["desktop", "mobile"], locales: ["fr"] },
      results: [{ file: "a.png" }, { file: null, ok: false }],
    }),
  );
  writeFile(outDir, "2026-12-05_2130_refonte/states.json", "{}");
  // Même minute, plus tard, mais avant dans l'ordre des noms.
  writeFile(
    outDir,
    "2026-12-05_2130_a/summary.json",
    JSON.stringify({ startedAt: "2026-12-05T20:30:40.000Z", interrupted: true, results: [] }),
  );
  // Tuée (SIGKILL) : pas de summary.json.
  writeFile(
    outDir,
    "2026-12-04_1000/atlas-data.js",
    atlasData({
      "summary.json": {
        startedAt: "2026-12-04T09:00:00.000Z",
        results: [{ file: "b.png", locale: "en", viewport: "tablet" }],
      },
      "scenarios.json": { scenarios: [{ steps: [{ file: "s.png" }, {}] }] },
      __live: true,
    }),
  );
  // Ancien format, sans date ni options.
  writeFile(outDir, "2026-12-01_0900/summary.json", '{"results":[null,{"file":"c.png"}]}');
  // Illisibles, étrangers ou vides : ignorés.
  writeFile(outDir, "broken/summary.json", "{nope");
  writeFile(outDir, "null/summary.json", "null");
  writeFile(outDir, "other/summary.json", '{"total":3}');
  writeFile(outDir, "broken-live/atlas-data.js", "window.__ATLAS_DATA__ = {nope");
  writeFile(
    outDir,
    "just-started/atlas-data.js",
    atlasData({ "summary.json": { startedAt: "2026-12-09T09:00:00.000Z", results: [] } }),
  );
  writeFile(outDir, "notes/readme.txt", "");
  writeFile(outDir, "file.txt", "");

  it("gives every readable report, the latest first, and skips the others", () => {
    expect(listReports(outDir)).toEqual([
      {
        id: "2026-12-05_2130_a",
        startedAt: "2026-12-05T20:30:40.000Z",
        captures: 0,
        images: 0,
        viewports: [],
        locales: [],
        states: false,
        scenarios: false,
        interrupted: true,
      },
      {
        id: "2026-12-05_2130_refonte",
        name: "Refonte",
        startedAt: "2026-12-05T20:30:10.000Z",
        captures: 1,
        images: 1,
        viewports: ["desktop", "mobile"],
        locales: ["fr"],
        states: true,
        scenarios: false,
      },
      {
        id: "2026-12-04_1000",
        startedAt: "2026-12-04T09:00:00.000Z",
        captures: 1,
        images: 2,
        viewports: ["tablet"],
        locales: ["en"],
        states: false,
        scenarios: true,
        interrupted: true,
      },
      {
        id: "2026-12-01_0900",
        startedAt: new Date(2026, 11, 1, 9, 0).toISOString(),
        captures: 1,
        images: 1,
        viewports: [],
        locales: [],
        states: false,
        scenarios: false,
      },
    ]);
    expect(listReports(path.join(tmp.dir, "nothing"))).toEqual([]);
  });

  it("shows the running capture from its start", () => {
    const [first] = listReports(outDir, path.join(outDir, "just-started"));
    expect(first).toMatchObject({ id: "just-started", live: true, captures: 0 });
    expect(first).not.toHaveProperty("interrupted");
  });

  it("finds the latest report by date, not by name", () => {
    expect(findLatestReport(outDir)).toBe(path.join(outDir, "2026-12-05_2130_a"));
    expect(findLatestReport(path.join(tmp.dir, "nothing"))).toBeNull();
  });

  it("gives the current report, null outside of the directory", () => {
    const current = (dir: string | null) => reportHistory(outDir, dir, false).current;
    expect(current(path.join(outDir, "2026-12-04_1000"))).toBe("2026-12-04_1000");
    expect(current(path.join(tmp.dir, "elsewhere", "2026-12-04_1000"))).toBeNull();
    expect(current(null)).toBeNull();
  });
});

describe("report cache", () => {
  it("reads the report again when its file changes, or is removed", () => {
    const outDir = path.join(tmp.dir, "cache");
    const write = (n: number) =>
      writeFile(
        outDir,
        "r/summary.json",
        JSON.stringify({ results: Array(n).fill({ file: "a" }) }),
      );
    write(1);
    expect(listReports(outDir)[0]?.captures).toBe(1);
    write(12);
    expect(listReports(outDir)[0]?.captures).toBe(12);
    writeFile(outDir, "r/summary.json", "{nope");
    expect(listReports(outDir)).toEqual([]);
  });
});

describe("number of images", () => {
  const outDir = path.join(tmp.dir, "images");
  const scenarios = (n: number) =>
    JSON.stringify({
      scenarios: [{ steps: Array.from({ length: n }, (_, i) => ({ file: `s${i}` })) }],
    });
  const counts = () => listReports(outDir).map((r) => [r.captures, r.images]);

  it("adds scenarios and states to the pages, and follows their files", () => {
    writeFile(outDir, "r/summary.json", '{"results":[{"file":"a"}]}');
    expect(counts()).toEqual([[1, 1]]);
    // Refaits ou retirés sans toucher à `summary.json` : le cache suit leurs fichiers.
    writeFile(outDir, "r/scenarios.json", scenarios(3));
    expect(counts()).toEqual([[1, 4]]);
    writeFile(outDir, "r/states.json", '{"items":[{"states":{"rest":{"file":"b"}}}]}');
    expect(counts()).toEqual([[1, 5]]);
    writeFile(outDir, "r/scenarios.json", scenarios(12));
    expect(counts()).toEqual([[1, 14]]);
  });

  it("keeps a report with a broken scenarios.json, with its pages", () => {
    writeFile(outDir, "r/scenarios.json", "{nope");
    expect(counts()).toEqual([[1, 1]]);
  });
});

describe("findReport", () => {
  it("accepts only the name of a readable report", () => {
    const outDir = path.join(tmp.dir, "find");
    const dir = path.dirname(writeFile(outDir, "un été/summary.json", '{"results":[]}'));
    writeFile(outDir, "un été/nested/summary.json", '{"results":[]}');
    writeFile(outDir, "started/atlas-data.js", atlasData({ "summary.json": { results: [] } }));
    writeFile(tmp.dir, "summary.json", '{"results":[]}');
    expect(findReport(outDir, encodeURIComponent("un été"))).toBe(dir);
    for (const id of ["", ".", "..", "%2e%2e", "un%20%C3%A9t%C3%A9%2Fnested", "x", "%"])
      expect(findReport(outDir, id), id).toBeNull();
    // Capture à peine lancée : ouvrable seulement si elle est celle de ce serveur.
    const started = path.join(outDir, "started");
    expect(isReport(started)).toBe(false);
    expect(findReport(outDir, "started")).toBeNull();
    expect(findReport(outDir, "started", started)).toBe(started);
  });
});
