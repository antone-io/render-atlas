import { describe, expect, it } from "vitest";

import {
  centerOnMini,
  clampZoom,
  interpolate,
  MAX_Z,
  MIN_Z,
  miniScale,
  miniViewport,
  searchItems,
  targetFor,
  wheelDelta,
  wheelZoomFactor,
  zoomAt,
  zoomClasses,
  zoomReset,
} from "../../../../../viewer/src/features/canvas/libs/view.js";

const area = { w: 1000, h: 800 };

describe("zoom", () => {
  it("clamps the zoom", () => {
    expect(clampZoom(100)).toBe(MAX_Z);
    expect(clampZoom(0)).toBe(MIN_Z);
    expect(clampZoom(1.5)).toBe(1.5);
  });

  it("keeps the point under the pointer in place", () => {
    const view = { x: 30, y: -20, z: 0.5 };
    const next = zoomAt(view, 2, 400, 300);
    const world = { x: (400 - view.x) / view.z, y: (300 - view.y) / view.z };
    expect(next.z).toBe(1);
    expect(world.x * next.z + next.x).toBeCloseTo(400);
    expect(world.y * next.z + next.y).toBeCloseTo(300);
  });

  it("zooms back to 100 % around the center", () => {
    const next = zoomReset({ x: 100, y: 50, z: 0.25 }, area);
    expect(next.z).toBe(1);
    expect(((500 - 100) / 0.25) * 1 + next.x).toBeCloseTo(500);
  });

  it("fits a rect in the center with a margin and a max zoom", () => {
    const t = targetFor({ x: 0, y: 0, w: 2000, h: 400 }, area, 50);
    expect(t.z).toBeCloseTo(0.45);
    expect(t.x + 1000 * t.z).toBeCloseTo(500);
    expect(t.y + 200 * t.z).toBeCloseTo(400);
    expect(targetFor({ x: 0, y: 0, w: 10, h: 10 }, area, 64, 4).z).toBe(4);
  });

  it("animates from one view to the other", () => {
    const from = { x: 0, y: 0, z: 1 };
    const to = { x: -500, y: -400, z: 4 };
    expect(interpolate(from, to, area, 0)).toEqual(from);
    const end = interpolate(from, to, area, 1);
    expect(end.z).toBeCloseTo(4);
    expect(end.x).toBeCloseTo(-500);
    expect(interpolate(from, to, area, 0.5).z).toBeCloseTo(2);
  });

  it("hides small labels when zoomed out and pixelates when zoomed in", () => {
    expect(zoomClasses(1)).toEqual({ zs: false, zr: false, zh: false, px: false });
    expect(zoomClasses(0.05)).toEqual({ zs: true, zr: true, zh: true, px: false });
    expect(zoomClasses(3).px).toBe(true);
  });
});

describe("wheel", () => {
  it("converts lines and pages to pixels", () => {
    expect(wheelDelta({ deltaX: 1, deltaY: 2, deltaMode: 1 }, area)).toEqual({ dx: 16, dy: 32 });
    expect(wheelDelta({ deltaX: 0, deltaY: 1, deltaMode: 2 }, area)).toEqual({ dx: 0, dy: 800 });
    expect(wheelDelta({ deltaX: 3, deltaY: 4, deltaMode: 0 }, area)).toEqual({ dx: 3, dy: 4 });
  });

  it("zooms in on a negative delta, with a bounded step", () => {
    expect(wheelZoomFactor(-150)).toBeCloseTo(wheelZoomFactor(-60));
    expect(wheelZoomFactor(-60)).toBeGreaterThan(1);
    expect(wheelZoomFactor(60)).toBeLessThan(1);
  });
});

describe("minimap", () => {
  const bounds = { x: -100, y: -50, w: 4400, h: 3000 };

  it("fits the world in 220 × 150", () => {
    const m = miniScale(bounds);
    expect(m.k).toBeCloseTo(0.05);
    expect(m.w).toBe(220);
    expect(m.h).toBe(150);
    expect(miniScale({ x: 0, y: 0, w: 100000, h: 10 }).h).toBe(30);
  });

  it("draws the visible area and centers the view on a click", () => {
    const { k } = miniScale(bounds);
    const view = { x: 100, y: 50, z: 1 };
    expect(miniViewport(view, area, bounds, k)).toEqual({ x: 0, y: 0, w: 1000 * k, h: 800 * k });
    const next = centerOnMini(view, area, bounds, k, 110, 75);
    const wx = 110 / k - 100;
    expect(wx * next.z + next.x).toBeCloseTo(500);
  });
});

describe("searchItems", () => {
  it("finds captures by text, without case", () => {
    const items = [
      { search: "/comments Button New" },
      { search: "/admin Menu" },
      { search: "/comments scenario" },
    ];
    expect(searchItems(items, " COMMENTS ")).toEqual([0, 2]);
    expect(searchItems(items, "")).toEqual([]);
    expect(searchItems(items, "nope")).toEqual([]);
  });
});
