import { describe, expect, it } from "vitest";

import type { ReportHistory, ReportInfo } from "../../../../src/report/history-types.js";
import { formatDate } from "../../../../viewer/src/libs/format.js";
import {
  isReportHistory,
  mergeHistory,
  reportParts,
  versionOptions,
  viewForReport,
} from "../../../../viewer/src/libs/report-history.js";

const info = (over: Partial<ReportInfo> = {}): ReportInfo => ({
  id: "2026-12-05_2130",
  startedAt: "2026-12-05T20:30:00.000Z",
  captures: 12,
  viewports: ["desktop"],
  locales: ["fr"],
  states: false,
  scenarios: false,
  ...over,
});
const history = (over: Partial<ReportHistory> = {}): ReportHistory => ({
  version: 1,
  current: "b",
  reports: [info({ id: "b" }), info({ id: "a" })],
  ...over,
});

describe("isReportHistory", () => {
  it("accepts the contract only", () => {
    expect(isReportHistory(history())).toBe(true);
    expect(isReportHistory(null)).toBe(false);
    expect(isReportHistory({ version: 2, reports: [] })).toBe(false);
    expect(isReportHistory({ version: 1 })).toBe(false);
  });
});

describe("reportParts", () => {
  const date = formatDate(info().startedAt);

  it("gives the date and the number of images, and the name when there is one", () => {
    expect(reportParts(info({ images: 283 }))).toEqual({
      date,
      images: 283,
      imagesText: "283 images",
    });
    expect(reportParts(info({ name: "Mobile redesign", images: 1 }))).toEqual({
      date,
      name: "Mobile redesign",
      images: 1,
      imagesText: "1 image",
    });
  });

  it("falls back to the pages with a server that does not give the images", () => {
    expect(reportParts(info()).images).toBe(12);
  });

  it("says stopped or live, live first", () => {
    expect(reportParts(info({ interrupted: true })).status).toBe("stopped");
    expect(reportParts(info({ interrupted: true, live: true })).status).toBe("live");
  });
});

describe("versionOptions", () => {
  it("shows the version of the URL, else the current report, in the server order", () => {
    const shown = versionOptions(history(), "a");
    expect(shown.value).toBe("a");
    expect(shown.options.map((o) => o.value)).toEqual(["b", "a"]);
    expect(versionOptions(history(), null).value).toBe("b");
  });

  it("keeps a way back to a current report that is not in the list", () => {
    const { value, options } = versionOptions(history({ current: null }), null);
    expect(value).toBe("");
    expect(options[0]).toEqual({ value: "", report: null });
    expect(options).toHaveLength(3);
  });
});

describe("viewForReport", () => {
  it("keeps the view, or goes to Pages when the version has no such data", () => {
    expect(viewForReport("canvas", info())).toBe("canvas");
    expect(viewForReport("states", info())).toBe("index");
    expect(viewForReport("states", info({ states: true }))).toBe("states");
    expect(viewForReport("scenarios", info({ states: true }))).toBe("index");
    expect(viewForReport("scenarios", info({ scenarios: true }))).toBe("scenarios");
  });
});

describe("mergeHistory", () => {
  const next = history({ current: "c", reports: [info({ id: "c" }), ...history().reports] });

  it("keeps the report of the open page when another capture starts", () => {
    const merged = mergeHistory(history(), next, false);
    expect(merged.current).toBe("b");
    expect(merged.reports).toHaveLength(3);
  });

  it("follows the server at the first load and during a live capture", () => {
    expect(mergeHistory(null, next, false)).toBe(next);
    expect(mergeHistory(history({ current: null, reports: [] }), next, false)).toBe(next);
    expect(mergeHistory(history(), next, true)).toBe(next);
  });
});
