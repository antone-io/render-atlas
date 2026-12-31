import { describe, expect, it } from "vitest";

import type {
  RefreshStatus,
  SourceChange,
  StaleReport,
} from "../../../../src/report/stale-types.js";
import {
  causeLines,
  changeLines,
  codeText,
  isFresh,
  isStaleReport,
  isWaiting,
  waitingPages,
} from "../../../../viewer/src/libs/stale.js";

const change = (file: string, kind: SourceChange["change"] = "changed") => ({
  file,
  change: kind,
});
const report: StaleReport = {
  version: 1,
  report: "one",
  revision: 1,
  pages: { a: { total: 1, changes: [change("a.ts")] }, b: { total: 0, changes: [] } },
  causes: [
    { ...change("layout.tsx"), pages: 12 },
    { ...change("a.ts", "deleted"), pages: 1 },
  ],
};

describe("isStaleReport", () => {
  it("refuses the answer of an older server", () => {
    expect(isStaleReport(report)).toBe(true);
    expect(isStaleReport({ error: "Unknown endpoint" })).toBe(false);
    expect(isStaleReport(null)).toBe(false);
  });
});

describe("waitingPages", () => {
  it("removes each page as soon as its new image is there", () => {
    const refresh = { report: "one", pages: ["a", "b"], done: 1, state: "running" as const };
    expect([...waitingPages(refresh)]).toEqual(["a", "b"]);
    expect([...waitingPages({ ...refresh, updated: ["a"] })]).toEqual(["b"]);
    expect(waitingPages(null).size).toBe(0);
  });
});

describe("changeLines", () => {
  it("names a few files, then counts the others", () => {
    const changes = [change("a.ts"), change("b.ts", "deleted"), change("c.ts", "added")];
    expect(changeLines({ total: 3, changes })).toEqual(["a.ts", "b.ts (deleted)", "c.ts (new)"]);
    expect(changeLines({ total: 9, changes: [...changes, change("d.ts")] }).at(-1)).toBe(
      "and 6 more",
    );
  });
});

describe("causeLines", () => {
  it("gives each file with its number of pages", () => {
    expect(causeLines(report)).toEqual(["layout.tsx · 12 pages", "a.ts (deleted) · 1 page"]);
  });
});

describe("codeText", () => {
  it("says changed, up to date, or unknown without a fingerprint", () => {
    expect(codeText(report, "a")).toBe("Changed: a.ts");
    expect(codeText(report, "b")).toBe("Up to date");
    expect(codeText(report, "old")).toMatch(/^Unknown/);
  });

  it("says nothing without server data", () => {
    expect(codeText(null, "a")).toBeNull();
    expect(codeText(report, undefined)).toBeNull();
  });
});

describe("isFresh", () => {
  const running = { report: "r", pages: ["a"], done: 0, state: "running", dir: "_refresh/one" };
  it("is true for the images of the running refresh only", () => {
    const refresh = running as RefreshStatus;
    expect(isFresh(refresh, "_refresh/one/states/a.png")).toBe(true);
    expect(isFresh(refresh, "_refresh/one-more/a.png")).toBe(false);
    expect(isFresh(refresh, "en/desktop/a.png")).toBe(false);
    expect(isFresh(refresh, null)).toBe(false);
    expect(isFresh({ ...refresh, state: "done" }, "_refresh/one/a.png")).toBe(false);
    expect(isFresh({ ...refresh, dir: undefined }, "_refresh/one/a.png")).toBe(false);
    expect(isFresh(null, "_refresh/one/a.png")).toBe(false);
  });
});

describe("isWaiting", () => {
  const refresh = { pages: ["a"], state: "running", dir: "_refresh/one" } as RefreshStatus;
  const waiting = new Set(["a"]);
  it("stops image by image, before the end of the page", () => {
    expect(isWaiting({ pageId: "a", file: "en/a.png" }, waiting, refresh)).toBe(true);
    expect(isWaiting({ pageId: "a", file: "_refresh/one/a.png" }, waiting, refresh)).toBe(false);
    expect(isWaiting({ pageId: "b", file: "en/b.png" }, waiting, refresh)).toBe(false);
  });

  it("is true for an empty place, false without a page id", () => {
    expect(isWaiting({ pageId: "a", file: null }, waiting, refresh)).toBe(true);
    expect(isWaiting({ file: "en/a.png" }, waiting, refresh)).toBe(false);
  });
});
