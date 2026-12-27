import { describe, expect, it } from "vitest";

import { anchorTo, elementBox, hasMoved, type Box } from "../../../../viewer/src/libs/anchor.js";

describe("anchorTo", () => {
  it("keeps its place in the image when the image moves or is zoomed", () => {
    let image: Box | null = { x: 100, y: 100, w: 200, h: 400 };
    const anchor = anchorTo({ x: 150, y: 200 }, () => image);
    expect(anchor()).toEqual({ x: 150, y: 200 });
    image = { x: 180, y: 60, w: 200, h: 400 };
    expect(anchor()).toEqual({ x: 230, y: 160 });
    image = { x: 0, y: 0, w: 400, h: 800 };
    expect(anchor()).toEqual({ x: 100, y: 200 });
  });

  it("is hidden out of the visible area or without its image, and comes back with it", () => {
    let image: Box | null = { x: 100, y: 100, w: 200, h: 400 };
    const area = { x: 0, y: 50, w: 1000, h: 800 };
    const anchor = anchorTo(
      { x: 150, y: 200 },
      () => image,
      () => area,
    );
    image = { x: 100, y: -2900, w: 200, h: 400 };
    expect(anchor()).toBeNull();
    image = null;
    expect(anchor()).toBeNull();
    image = { x: 110, y: 100, w: 200, h: 400 };
    expect(anchor()).toEqual({ x: 160, y: 200 });
  });
});

describe("hasMoved", () => {
  it("ignores a rounding, sees a move and a lost image", () => {
    const start = { x: 10, y: 10 };
    expect(hasMoved(start, { x: 10.4, y: 9.8 })).toBe(false);
    expect(hasMoved(start, { x: 10, y: 14 })).toBe(true);
    expect(hasMoved(start, null)).toBe(true);
  });
});

describe("elementBox", () => {
  it("reads the box of an element, null once it left the page", () => {
    const el = {
      isConnected: true,
      getBoundingClientRect: () => ({ left: 5, top: 6, width: 7, height: 8 }),
    };
    expect(elementBox(el as unknown as Element)).toEqual({ x: 5, y: 6, w: 7, h: 8 });
    el.isConnected = false;
    expect(elementBox(el as unknown as Element)).toBeNull();
  });
});
