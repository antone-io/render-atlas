import { describe, expect, it } from "vitest";

import {
  buildCanvasData,
  type CanvasItem,
  type PageSource,
  type StateSource,
} from "../../../../../viewer/src/features/canvas/libs/layout.js";
import {
  findSaved,
  layoutFor,
  readMemory,
  savedItem,
  writeMemory,
  type MemoryStorage,
} from "../../../../../viewer/src/features/canvas/libs/memory.js";

const page = (route: string, dir: string): PageSource => ({
  route,
  routeKey: route.slice(1),
  locale: "fr",
  viewport: "desktop",
  url: `http://localhost:3000${route}`,
  file: `${dir}${route}.png`,
});
const state = (route: string, label: string, file: string): StateSource => ({
  label,
  component: "Button",
  locale: "fr",
  viewport: "desktop",
  page: { route, routeKey: route.slice(1) },
  states: { hover: { file } },
});
const itemsOf = (results: PageSource[], states: StateSource[] = []): CanvasItem[] =>
  buildCanvasData({ results, states }, () => null)[0]!.items;

function memoryStorage(text: string | null = null): MemoryStorage {
  let data = text;
  return { getItem: () => data, setItem: (_key, value) => void (data = value) };
}

describe("canvas memory storage", () => {
  it("gives back what was saved", () => {
    const storage = memoryStorage();
    const memory = {
      pick: { locale: "fr", viewport: "mobile" },
      item: savedItem(itemsOf([page("/a", "x")])[0]!),
    };
    writeMemory(storage, memory);
    expect(readMemory(storage)).toEqual(memory);
  });

  it("is empty without storage, with broken JSON, an unknown shape, or refused storage", () => {
    const empty = { pick: null, item: null };
    const refused: MemoryStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(readMemory(null)).toEqual(empty);
    expect(readMemory(memoryStorage("{nope"))).toEqual(empty);
    expect(readMemory(memoryStorage('{"pick":{"locale":1},"item":"x"}'))).toEqual(empty);
    expect(readMemory(refused)).toEqual(empty);
    expect(() => writeMemory(refused, empty)).not.toThrow();
  });
});

describe("findSaved", () => {
  const before = itemsOf(
    [page("/a", "x"), page("/b", "x")],
    [state("/b", "Save", "1.png"), state("/b", "Save", "2.png")],
  );

  it("finds the same capture at another index", () => {
    const after = itemsOf([page("/0", "x"), page("/a", "x"), page("/b", "x")]);
    const saved = savedItem(before.find((i) => i.title === "/b")!);
    expect(after[findSaved(after, saved)]?.title).toBe("/b");
  });

  it("uses the file to tell two elements with the same title apart, else takes the first", () => {
    const second = savedItem(before.find((i) => i.file === "2.png")!);
    expect(before[findSaved(before, second)]?.file).toBe("2.png");
    const renamed = itemsOf([page("/b", "x")], [state("/b", "Save", "9.png")]);
    expect(renamed[findSaved(renamed, second)]?.file).toBe("9.png");
  });

  it("falls back to the page of the route, then to nothing", () => {
    const saved = savedItem(before.find((i) => i.file === "1.png")!);
    const pages = itemsOf([page("/a", "x"), page("/b", "x")]);
    expect(pages[findSaved(pages, saved)]?.title).toBe("/b");
    expect(findSaved(itemsOf([page("/a", "x")]), saved)).toBe(-1);
    expect(findSaved(before, null)).toBe(-1);
  });
});

describe("layoutFor", () => {
  const layouts = [
    { locale: "en", viewport: "desktop" },
    { locale: "en", viewport: "mobile" },
    { locale: "fr", viewport: "desktop" },
  ];

  it("takes the choice, else the same viewport, else the same locale, else the first", () => {
    expect(layoutFor(layouts, { locale: "fr", viewport: "desktop" })).toBe(layouts[2]);
    expect(layoutFor(layouts, { locale: "fr", viewport: "mobile" })).toBe(layouts[1]);
    expect(layoutFor(layouts, { locale: "fr", viewport: "tablet" })).toBe(layouts[2]);
    expect(layoutFor(layouts, { locale: "de", viewport: "tablet" })).toBe(layouts[0]);
    expect(layoutFor(layouts, null)).toBe(layouts[0]);
    expect(layoutFor([], null)).toBeUndefined();
  });
});
