import { describe, expect, it } from "vitest";

import type { SourceChange, StaleReport } from "../../../../src/report/stale-types.js";
import {
  causeLines,
  changeLines,
  codeText,
  isStaleReport,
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
