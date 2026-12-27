import { describe, expect, it } from "vitest";

import {
  countText,
  hitsText,
  localeOrder,
  withPageId,
  withPersona,
} from "../../../../../viewer/src/features/canvas/libs/filters.js";

describe("canvas toolbar", () => {
  it("writes the counter with singular and plural", () => {
    expect(countText(1)).toBe("1 image");
    expect(countText(318)).toBe("318 images");
  });

  it("writes the search position", () => {
    expect(hitsText({ q: "", hits: 0, hit: -1 })).toBe("");
    expect(hitsText({ q: "blog", hits: 0, hit: -1 })).toBe("no match");
    expect(hitsText({ q: "blog", hits: 3, hit: 1 })).toBe("2/3");
    // Une autre capture est sélectionnée : le total seul.
    expect(hitsText({ q: "blog", hits: 3, hit: -1 })).toBe("3");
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

describe("localeOrder", () => {
  it("goes account by account, in the order of the config", () => {
    expect(localeOrder(["fr", "en"], ["free", "admin"])).toEqual([
      "fr · free",
      "en · free",
      "fr · admin",
      "en · admin",
    ]);
    expect(localeOrder(["fr", "en"])).toEqual(["fr", "en"]);
    expect(localeOrder()).toEqual([]);
  });
});

describe("withPageId", () => {
  const list = [
    { locale: "fr", viewport: "desktop", routeKey: "a", persona: "admin" },
    { locale: "fr", viewport: "mobile", routeKey: "a" },
  ];

  it("gives the page to capture again, persona included", () => {
    expect(withPageId(list, (x) => x.routeKey).map((x) => x.pageId)).toEqual([
      "admin/fr/desktop/a",
      "fr/mobile/a",
    ]);
  });

  it("keeps only the outdated pages when asked", () => {
    const only = new Set(["fr/mobile/a"]);
    expect(withPageId(list, (x) => x.routeKey, only)).toEqual([
      { ...list[1], pageId: "fr/mobile/a" },
    ]);
    // Élément sans page connue : ni page à refaire, ni obsolète.
    expect(withPageId(list, () => undefined, only)).toEqual([]);
    expect(withPageId(list, () => undefined)[0]?.pageId).toBeUndefined();
  });
});
