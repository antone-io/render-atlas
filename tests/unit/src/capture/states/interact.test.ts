import { describe, expect, it } from "vitest";

import { clipIn } from "../../../../../src/capture/states/interact.js";

describe("clipIn", () => {
  const viewport = { width: 800, height: 600 };
  const none = { width: 0, height: 0 };

  it("moves the frame rectangles into the page, with the margin, on whole pixels", () => {
    const box = { x: 100, y: 50, scale: 1, visible: { x: 100, y: 50, width: 400, height: 300 } };
    expect(clipIn([{ x: 10, y: 10, width: 20, height: 10 }], 8, box, viewport, none)).toEqual({ x: 102, y: 52, width: 36, height: 26 });
  });

  it("stays inside the visible part of the frame", () => {
    const box = { x: 100, y: 50, scale: 1, visible: { x: 100, y: 50, width: 400, height: 300 } };
    expect(clipIn([{ x: 0, y: 0, width: 20, height: 10 }], 8, box, viewport, none)).toEqual({ x: 100, y: 50, width: 28, height: 18 });
    expect(clipIn([{ x: 500, y: 0, width: 20, height: 10 }], 8, box, viewport, none)).toBeNull();
  });

  it("follows the scale of a reduced iframe", () => {
    const box = { x: 0, y: 0, scale: 0.5, visible: { x: 0, y: 0, width: 800, height: 600 } };
    expect(clipIn([{ x: 100, y: 100, width: 40, height: 20 }], 0, box, viewport, none)).toEqual({ x: 50, y: 50, width: 20, height: 10 });
  });

  it("widens a small element by default, then keeps the visible part of the frame", () => {
    const box = { x: 100, y: 50, scale: 1, visible: { x: 100, y: 50, width: 400, height: 300 } };
    expect(clipIn([{ x: 190, y: 140, width: 20, height: 20 }], 8, box, viewport)).toEqual({ x: 120, y: 100, width: 360, height: 200 });
  });
});
