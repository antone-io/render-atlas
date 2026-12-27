import { describe, expect, it } from "vitest";

import type { PageResult } from "../../../../../src/report/types.js";
import {
  ALL,
  captureNotes,
  countBy,
  filterItems,
  formatDuration,
  groupItems,
  isNarrow,
  OUTDATED,
  personaPrefix,
  toItems,
  uniqueValues,
  type Filters,
} from "../../../../../viewer/src/features/gallery/libs/items.js";
import { summaryStats } from "../../../../../viewer/src/features/gallery/libs/summary-stats.js";

function result(over: Partial<PageResult>): PageResult {
  return {
    route: "/",
    routeKey: "",
    locale: "en",
    viewport: "desktop",
    url: "http://localhost:3000/",
    ok: true,
    file: "shot.png",
    ms: 1200,
    ...over,
  };
}

const results = [
  result({ route: "/blog/b", routeKey: "blog/b", viewport: "mobile" }),
  result({ route: "/", routeKey: "", locale: "fr" }),
  result({ route: "/blog/a", routeKey: "blog/a", ok: false, error: "Timeout" }),
  result({ route: "/blog/a", routeKey: "blog/a", locale: "fr", warnings: ["redirected to /fr"] }),
];
const none: Filters = { status: ALL, viewport: ALL, locale: ALL, persona: ALL, query: "" };

describe("toItems", () => {
  it("sorts by route, then viewport, then locale, and sets group and state", () => {
    const items = toItems(results);
    expect(items.map((i) => [i.routeKey, i.locale, i.viewport])).toEqual([
      ["", "fr", "desktop"],
      ["blog/a", "en", "desktop"],
      ["blog/a", "fr", "desktop"],
      ["blog/b", "en", "mobile"],
    ]);
    expect(items.map((i) => i.group)).toEqual(["root", "blog", "blog", "blog"]);
    expect(items.map((i) => i.state)).toEqual(["ok", "failed", "redirect", "ok"]);
  });

  it("keeps a stable id from the summary order", () => {
    expect(toItems(results)[0]?.id).toBe("1");
  });
});

describe("filterItems", () => {
  const items = toItems(results);

  it("returns every item without a filter", () => {
    expect(filterItems(items, none)).toHaveLength(4);
  });

  it("combines status, viewport, locale and query", () => {
    expect(filterItems(items, { ...none, status: "failed" }).map((i) => i.route)).toEqual([
      "/blog/a",
    ]);
    expect(filterItems(items, { ...none, viewport: "mobile" }).map((i) => i.route)).toEqual([
      "/blog/b",
    ]);
    expect(
      filterItems(items, { ...none, locale: "fr", query: " BLOG " }).map((i) => i.route),
    ).toEqual(["/blog/a"]);
  });

  it("ignores the skipped filter, for the counts of that filter group", () => {
    const filters = { ...none, status: "failed", locale: "fr" };
    expect(filterItems(items, filters)).toHaveLength(0);
    expect(filterItems(items, filters, "status")).toHaveLength(2);
  });
});

describe("countBy, groupItems, uniqueValues", () => {
  const items = toItems(results);

  it("counts by key", () => {
    expect([...countBy(items, (i) => i.locale)]).toEqual([
      ["fr", 2],
      ["en", 2],
    ]);
  });

  it("groups in item order", () => {
    expect(groupItems(items).map(([group, list]) => [group, list.length])).toEqual([
      ["root", 1],
      ["blog", 3],
    ]);
  });

  it("lists unique values in item order", () => {
    expect(uniqueValues(items, "viewport")).toEqual(["desktop", "mobile"]);
  });
});

describe("captureNotes", () => {
  it("puts warnings first, then the error", () => {
    expect(captureNotes({ warnings: ["slow"], error: "Timeout" })).toEqual(["slow", "Timeout"]);
    expect(captureNotes({})).toEqual([]);
  });
});

describe("isNarrow", () => {
  it("uses the width, else the viewport name", () => {
    const [item] = toItems([result({})]);
    if (!item) throw new Error("no item");
    expect(isNarrow({ ...item, width: 390 })).toBe(true);
    expect(isNarrow({ ...item, width: 1440 })).toBe(false);
    expect(isNarrow({ ...item, viewport: "mobile" })).toBe(true);
  });
});

describe("formatDuration", () => {
  it("formats ms, seconds and minutes", () => {
    expect(formatDuration(450)).toBe("450 ms");
    expect(formatDuration(12_340)).toBe("12.3 s");
    expect(formatDuration(125_000)).toBe("2 min 5 s");
  });
});

describe("summaryStats", () => {
  it("dims a zero failed or loading count", () => {
    const stats = summaryStats({ counts: { ok: 3, failed: 0, loading: 1, skipped: 2 } }, 4);
    expect(stats.map((s) => [s.label, s.value, s.dim ?? false])).toEqual([
      ["Captures", 4, false],
      ["OK", 3, false],
      ["Failed", 0, true],
      ["Loading", 1, false],
      ["Skipped", 2, false],
    ]);
    expect(stats.find((s) => s.label === "Failed")?.tone).toBe("danger");
  });
});

describe("persona filter", () => {
  const items = toItems([
    result({ route: "/price", routeKey: "price", persona: "admin" }),
    result({ route: "/price", routeKey: "price", persona: "agence" }),
    result({ route: "/login", routeKey: "login", persona: "admin" }),
  ]);

  it("filters by persona and lists the personas", () => {
    expect(filterItems(items, { ...none, persona: "agence" }).map((i) => i.routeKey)).toEqual([
      "price",
    ]);
    expect(filterItems(items, { ...none, persona: "agence" }, "persona")).toHaveLength(3);
    expect(uniqueValues(items, "persona")).toEqual(["admin", "agence"]);
  });

  it("has no persona value or prefix in a report without personas", () => {
    expect(uniqueValues(toItems(results), "persona")).toEqual([]);
    expect(personaPrefix({})).toBe("");
    expect(personaPrefix({ persona: "agence" })).toBe("agence · ");
  });
});

describe("outdated images", () => {
  const items = toItems(results, new Set(["en/mobile/blog/b"]));

  it("marks the pages whose code changed", () => {
    expect(items.filter((i) => i.stale).map((i) => i.pageId)).toEqual(["en/mobile/blog/b"]);
    expect(toItems(results).some((i) => i.stale)).toBe(false);
  });

  it("filters them, except for the counters of this filter", () => {
    const filters = { ...none, code: OUTDATED };
    expect(filterItems(items, filters)).toHaveLength(1);
    expect(filterItems(items, filters, "code")).toHaveLength(4);
    expect(filterItems(items, { ...none, code: ALL })).toHaveLength(4);
  });
});
