import { describe, expect, it } from "vitest";

import {
  addIds,
  boundsOf,
  groupContext,
  groupPaths,
  idsIn,
  pagesOf,
  rectBetween,
  toggleId,
} from "../../../../../viewer/src/features/canvas/libs/selection.js";
import type { CaptureContext } from "../../../../../viewer/src/libs/capture-context.js";

const context = (route: string, file: string | null = `${route.slice(1)}.png`): CaptureContext => ({
  kind: "page",
  route,
  url: `http://localhost:3000${route}`,
  locale: "fr",
  viewport: "desktop",
  file,
});

describe("choosing captures", () => {
  it("adds a capture at the end, then removes it", () => {
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleId(["a", "b"], "a")).toEqual(["b"]);
  });

  it("adds the captures of a frame once, after the ones already chosen", () => {
    expect(addIds(["b"], ["a", "b", "c"])).toEqual(["b", "a", "c"]);
  });
});

describe("selection frame", () => {
  it("is the same in every direction", () => {
    const frame = { x: 10, y: 20, w: 30, h: 40 };
    expect(rectBetween(10, 20, 40, 60)).toEqual(frame);
    expect(rectBetween(40, 60, 10, 20)).toEqual(frame);
    expect(rectBetween(40, 20, 10, 60)).toEqual(frame);
  });

  it("takes every capture it touches", () => {
    const items = [
      { id: "inside", x: 10, y: 10, w: 10, h: 10 },
      { id: "partly", x: 45, y: 0, w: 100, h: 100 },
      { id: "outside", x: 60, y: 0, w: 10, h: 10 },
    ];
    expect(idsIn(items, { x: 0, y: 0, w: 50, h: 50 })).toEqual(["inside", "partly"]);
  });
});

describe("group", () => {
  it("has the smallest rectangle around its captures", () => {
    expect(
      boundsOf([
        { x: 10, y: 50, w: 10, h: 10 },
        { x: -5, y: 60, w: 5, h: 100 },
      ]),
    ).toEqual({ x: -5, y: 50, w: 25, h: 110 });
    expect(boundsOf([])).toBeNull();
  });

  it("captures each page once, and skips an image without a page", () => {
    expect(pagesOf([{ pageId: "p1" }, { pageId: "p2" }, { pageId: "p1" }, {}])).toEqual([
      "p1",
      "p2",
    ]);
  });

  it("copies one path per image, absolute when the folder is known", () => {
    const items = [{ file: "a.png" }, { file: null }, { file: "b.png" }, { file: "a.png" }];
    expect(groupPaths(items, null)).toBe("a.png\nb.png");
    expect(groupPaths(items, "/report")).toBe("/report/a.png\n/report/b.png");
    expect(groupPaths([{ file: null }], null)).toBe("");
  });

  it("copies the contexts with an empty line between them, without repeats", () => {
    const text = groupContext(
      [{ context: context("/a") }, { context: context("/b") }, { context: context("/a") }],
      null,
    );
    const blocks = text.split("\n\n");
    expect(blocks).toHaveLength(2);
    expect(blocks.every((b) => b.startsWith("[renderAtlas]\nPage: /"))).toBe(true);
    expect(blocks[1]).toContain("Image: b.png");
  });
});
