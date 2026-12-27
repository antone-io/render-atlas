import { afterEach, describe, expect, it, vi } from "vitest";

import {
  currentReportId,
  displayedReport,
  reportIdFrom,
  reportUrl,
  setServedReport,
  shotUrl,
  withReport,
} from "../../../../viewer/src/libs/report-source.js";

const page = (search: string, data?: Record<string, unknown>) =>
  vi.stubGlobal("window", { location: { search }, __ATLAS_DATA__: data });

afterEach(() => {
  vi.unstubAllGlobals();
  setServedReport(null);
});

describe("reportIdFrom", () => {
  it("reads ?report=, null when absent or empty", () => {
    expect(reportIdFrom("?report=2026-12-05_2130_mobile")).toBe("2026-12-05_2130_mobile");
    expect(reportIdFrom("?x=1")).toBeNull();
    expect(reportIdFrom("?report=")).toBeNull();
  });

  it("ignores a value that would leave /reports/", () => {
    for (const id of ["..", ".", "../api", "a%2Fb", "a%5Cb"])
      expect(reportIdFrom(`?report=${id}`)).toBeNull();
  });
});

describe("reportUrl", () => {
  it("serves the current report under /atlas/, each segment encoded", () => {
    page("");
    expect(reportUrl("fr/desktop/a b#1.png")).toBe("/atlas/fr/desktop/a%20b%231.png");
  });

  it("serves the version of the URL under /reports/<id>/", () => {
    page("?report=2026-12-05_2130");
    expect(reportUrl("summary.json")).toBe("/reports/2026-12-05_2130/summary.json");
    expect(reportUrl("fr/a b.png")).toBe("/reports/2026-12-05_2130/fr/a%20b.png");
  });

  it("keeps the images on the version of the data, the JSON files on the current report", () => {
    page("");
    setServedReport("2026-12-05_2130_%C3%A9");
    expect(reportUrl("fr/a.png")).toBe("/reports/2026-12-05_2130_%C3%A9/fr/a.png");
    expect(reportUrl("summary.json")).toBe("/atlas/summary.json");
    page("?report=other");
    expect(reportUrl("fr/a.png")).toBe("/reports/other/fr/a.png");
  });

  it("stays next to the page with embedded data (file://), whatever the URL says", () => {
    page("?report=2026-12-05_2130", {});
    expect(currentReportId()).toBeNull();
    expect(reportUrl("fr/a b.png")).toBe("fr/a%20b.png");
  });
});

describe("shotUrl", () => {
  it("changes when the image is taken again in the same file, also in file://", () => {
    const first = "2026-12-27T08:40:00.000Z";
    const second = "2026-12-27T08:41:30.000Z";
    page("");
    expect(shotUrl("fr/a b.png", first)).toBe("/atlas/fr/a%20b.png?v=2026-12-27T08%3A40%3A00.000Z");
    expect(shotUrl("fr/a.png", second)).not.toBe(shotUrl("fr/a.png", first));
    page("", {});
    expect(shotUrl("fr/a.png", first)).toBe("fr/a.png?v=2026-12-27T08%3A40%3A00.000Z");
  });

  it("is the plain address in a report without dates", () => {
    page("");
    expect(shotUrl("fr/a.png")).toBe("/atlas/fr/a.png");
  });
});

describe("withReport", () => {
  it("adds the version to a view link, or leaves the link alone", () => {
    expect(withReport("/canvas/", "2026-12-05_2130")).toBe("/canvas/?report=2026-12-05_2130");
    expect(withReport("/canvas/", null)).toBe("/canvas/");
  });
});

describe("displayedReport", () => {
  it("is the version of the URL, else the one of the data, decoded", () => {
    page("?report=one");
    setServedReport("two");
    expect(displayedReport()).toBe("one");
    page("");
    setServedReport("2026-12-05_2130_%C3%A9");
    expect(displayedReport()).toBe("2026-12-05_2130_é");
    setServedReport(null);
    expect(displayedReport()).toBeNull();
  });
});
