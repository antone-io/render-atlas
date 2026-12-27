import { describe, expect, it } from "vitest";

import {
  buildCanvas,
  type CanvasItem,
  type PageSource,
  type StateSource,
} from "../../../../../viewer/src/features/canvas/libs/layout.js";
import {
  findSaved,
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
  buildCanvas({ results, states }, () => null)!.items;

function memoryStorage(text: string | null = null): MemoryStorage {
  let data = text;
  return { getItem: () => data, setItem: (_key, value) => void (data = value) };
}

describe("canvas memory storage", () => {
  it("gives back what was saved", () => {
    const storage = memoryStorage();
    const item = savedItem(itemsOf([page("/a", "x")])[0]!);
    expect(item).toMatchObject({ route: "/a", locale: "fr", viewport: "desktop" });
    writeMemory(storage, item);
    expect(readMemory(storage)).toEqual(item);
    writeMemory(storage, null);
    expect(readMemory(storage)).toBeNull();
  });

  it("is empty without storage, with broken JSON, an unknown shape, or refused storage", () => {
    const refused: MemoryStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(readMemory(null)).toBeNull();
    expect(readMemory(memoryStorage("{nope"))).toBeNull();
    expect(readMemory(memoryStorage('{"item":{"kind":"page","route":"/a"}}'))).toBeNull();
    expect(readMemory(refused)).toBeNull();
    expect(() => writeMemory(refused, null)).not.toThrow();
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
    expect(findSaved(after, saved)?.title).toBe("/b");
  });

  it("uses the file to tell two elements with the same title apart, else takes the first", () => {
    const second = savedItem(before.find((i) => i.file === "2.png")!);
    expect(findSaved(before, second)?.file).toBe("2.png");
    const renamed = itemsOf([page("/b", "x")], [state("/b", "Save", "9.png")]);
    expect(findSaved(renamed, second)?.file).toBe("9.png");
  });

  it("falls back to the page of the route, then to nothing", () => {
    const saved = savedItem(before.find((i) => i.file === "1.png")!);
    const pages = itemsOf([page("/a", "x"), page("/b", "x")]);
    expect(findSaved(pages, saved)?.title).toBe("/b");
    expect(findSaved(itemsOf([page("/a", "x")]), saved)).toBeUndefined();
    expect(findSaved(before, null)).toBeUndefined();
  });

  it("stays on the same view, else on the same viewport, else on the route", () => {
    const at = (locale: string, viewport: string) => ({
      ...page("/a", `${locale}-${viewport}`),
      locale,
      viewport,
    });
    const pages = itemsOf([at("en", "desktop"), at("en", "mobile"), at("fr", "mobile")]);
    const saved = (locale: string, viewport: string) => ({
      ...savedItem(itemsOf([page("/a", "x")])[0]!),
      locale,
      viewport,
    });
    expect(findSaved(pages, saved("fr", "mobile"))?.view).toMatchObject({
      locale: "fr",
      viewport: "mobile",
    });
    expect(findSaved(pages, saved("fr", "desktop"))?.view).toMatchObject({
      locale: "en",
      viewport: "desktop",
    });
    expect(findSaved(pages, saved("fr", "tablet"))?.view.route).toBe("/a");
  });
});
