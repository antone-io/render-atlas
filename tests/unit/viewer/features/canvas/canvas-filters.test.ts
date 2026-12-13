import { describe, expect, it } from "vitest";

import {
  countText,
  hitsText,
  nextPick,
  NO_SEARCH,
  pagesOf,
  withPersona,
} from "../../../../../viewer/src/features/canvas/libs/filters.js";

const layouts = [
  { locale: "en", viewport: "desktop", sections: [{}, {}] },
  { locale: "fr", viewport: "desktop", sections: [{}] },
  { locale: "fr", viewport: "mobile", sections: [{}, {}, {}] },
] as never[];

describe("canvas filters", () => {
  it("counts the pages of a locale and viewport pair", () => {
    expect(pagesOf(layouts, "fr", "mobile")).toBe(3);
    expect(pagesOf(layouts, "en", "mobile")).toBe(0);
  });

  it("keeps the other filter when the pair exists", () => {
    expect(nextPick(layouts, { locale: "en", viewport: "desktop" }, "locale", "fr")).toEqual({
      locale: "fr",
      viewport: "desktop",
    });
  });

  it("moves the other filter when the pair is missing", () => {
    expect(nextPick(layouts, { locale: "en", viewport: "desktop" }, "viewport", "mobile")).toEqual({
      locale: "fr",
      viewport: "mobile",
    });
  });

  it("writes the counter with singular and plural", () => {
    expect(countText(1, 1)).toBe("1 image · 1 page");
    expect(countText(3, 2)).toBe("3 images · 2 pages");
  });

  it("writes the search position", () => {
    expect(hitsText(NO_SEARCH)).toBe("");
    expect(hitsText({ q: "blog", hits: [], hit: 0 })).toBe("no match");
    expect(hitsText({ q: "blog", hits: [4, 7, 9], hit: 1 })).toBe("2/3");
  });
});

describe("withPersona", () => {
  it("joins the persona to the locale, leaves the others", () => {
    const list = [
      { locale: "fr", viewport: "desktop", persona: "agence" },
      { locale: "fr", viewport: "desktop" },
    ];
    expect(withPersona(list).map((x) => x.locale)).toEqual(["fr · agence", "fr"]);
    expect(withPersona(list)[1]).toBe(list[1]);
  });
});
