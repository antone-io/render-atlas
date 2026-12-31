import { describe, expect, it } from "vitest";

import {
  badgeSize,
  centerOnMini,
  checkPlace,
  clampZoom,
  interpolate,
  isLabelHidden,
  isShown,
  itemAt,
  MAX_Z,
  MIN_Z,
  miniScale,
  miniViewport,
  nearestItem,
  nextCull,
  onScreen,
  searchItems,
  sectionAt,
  shimmerBox,
  targetFor,
  usesThumb,
  visibleRect,
  wheelDelta,
  wheelZoomFactor,
  worldPoint,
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
    const hidden = (z: number) =>
      Object.entries(zoomClasses(z))
        .filter(([key, on]) => on && key !== "px")
        .map(([key]) => key);
    // Du plus petit au plus grand : états, éléments, blocs, vues, titres des routes.
    expect(hidden(1)).toEqual([]);
    expect(hidden(0.2)).toEqual(["zs", "zr"]);
    expect(hidden(0.05)).toEqual(["zs", "zr", "zh", "zv", "zt"]);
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
    // Tous les mots, dans n'importe quel ordre.
    expect(searchItems(items, "new comments")).toEqual([0]);
  });
});

describe("culling", () => {
  const view = { x: 0, y: 0, z: 0.5 };

  it("covers the visible area with a margin", () => {
    expect(visibleRect(view, area)).toEqual({ x: -0, y: -0, w: 2000, h: 1600 });
    const cull = nextCull(null, view, area);
    expect(cull.x).toBeLessThan(0);
    expect(cull.x + cull.w).toBeGreaterThan(2000);
    expect(cull.z).toBe(0.5);
  });

  it("stays the same for a small move, changes for a large move or another zoom", () => {
    const cull = nextCull(null, view, area);
    expect(nextCull(cull, { ...view, x: -100 }, area)).toBe(cull);
    expect(nextCull(cull, { ...view, x: -2000 }, area)).not.toBe(cull);
    expect(nextCull(cull, { x: -500, y: -400, z: 1 }, area)).not.toBe(cull);
  });

  it("shows the captures near the view that are large enough to see", () => {
    const cull = nextCull(null, view, area);
    expect(isShown({ x: 100, y: 100, w: 1440, h: 900 }, cull)).toBe(true);
    expect(isShown({ x: 9000, y: 100, w: 1440, h: 900 }, cull)).toBe(false);
    expect(isShown({ x: 100, y: 100, w: 8, h: 8 }, cull)).toBe(false);
  });
});

describe("finding a capture in the world", () => {
  const items = [
    { x: 0, y: 0, w: 100, h: 100 },
    { x: 200, y: 0, w: 100, h: 1000 },
  ];

  it("gives the capture under a point", () => {
    expect(itemAt(items, 50, 50)).toBe(0);
    expect(itemAt(items, 250, 900)).toBe(1);
    expect(itemAt(items, 150, 50)).toBe(-1);
  });

  it("gives the capture nearest to the center of the view", () => {
    expect(nearestItem(items, { x: 100, y: 0, w: 200, h: 100 })).toBe(items[1]);
    expect(nearestItem(items, { x: 0, y: 0, w: 220, h: 100 })).toBe(items[0]);
    expect(nearestItem([], { x: 0, y: 0, w: 1, h: 1 })).toBeUndefined();
  });
});

describe("badgeSize", () => {
  it("shows the text, then the icon, then nothing", () => {
    const item = { w: 1000, h: 700 };
    expect(badgeSize(item, 0.2)).toBe("full");
    expect(badgeSize(item, 0.05)).toBe("icon");
    expect(badgeSize(item, 0.02)).toBeNull();
    // Bouton large mais plat : le texte couvrirait l'image.
    expect(badgeSize({ w: 1000, h: 100 }, 0.2)).toBe("icon");
  });
});

describe("onScreen", () => {
  it("gives the box of a capture in the window, for the current view", () => {
    const item = { x: 100, y: 40, w: 390, h: 844 };
    expect(onScreen(item, { x: 30, y: -10, z: 0.5 }, 8, 100)).toEqual({
      x: 88,
      y: 110,
      w: 195,
      h: 422,
    });
  });
});

describe("checkPlace", () => {
  it("puts the checkbox in the image, on its corner, or nowhere", () => {
    expect(checkPlace({ w: 400, h: 300 }, 0.5)).toBe("inside");
    expect(checkPlace({ w: 100, h: 50 }, 1)).toBe("corner");
    expect(checkPlace({ w: 100, h: 50 }, 0.3)).toBeNull();
  });
});

describe("worldPoint", () => {
  it("is the reverse of onScreen", () => {
    const view = { x: 30, y: -20, z: 0.5 };
    const at = onScreen({ x: 100, y: 200, w: 1, h: 1 }, view, 0, 0);
    expect(worldPoint(view, at.x, at.y)).toEqual({ x: 100, y: 200 });
  });
});

describe("sectionAt", () => {
  const sections = [
    { x: 0, y: 0, w: 100, h: 100, id: "a" },
    { x: 200, y: 0, w: 100, h: 100, id: "b" },
  ];
  it("finds the section under the pointer, or nothing between two", () => {
    expect(sectionAt(sections, 250, 50, 1)?.id).toBe("b");
    expect(sectionAt(sections, 150, 50, 1)).toBeUndefined();
  });

  it("includes the title, which keeps its screen size when zoomed out", () => {
    expect(sectionAt(sections, 50, -20, 1)?.id).toBe("a");
    expect(sectionAt(sections, 50, -200, 1)).toBeUndefined();
    expect(sectionAt(sections, 50, -200, 0.1)?.id).toBe("a");
  });
});

describe("shimmerBox", () => {
  const slant = Math.tan(Math.PI / 12);
  /** Place d'une bande dans le monde, à une période près. */
  const phase = (box: ReturnType<typeof shimmerBox>) => (box.x + box.y * slant) / box.period;

  it("covers the mounted part, with the same screen distance at any zoom", () => {
    const cull = { x: -500, y: 300, w: 4000, h: 2000, z: 0.1 };
    const box = shimmerBox(cull);
    expect(box.x).toBeLessThanOrEqual(cull.x);
    expect(box.x + box.w).toBeCloseTo(cull.x + cull.w);
    expect([box.y, box.h]).toEqual([300, 2000]);
    expect(box.period * cull.z).toBeCloseTo(shimmerBox({ ...cull, z: 2 }).period * 2);
  });

  it("keeps the bands in place when the mounted part moves", () => {
    const at = (x: number, y: number) => phase(shimmerBox({ x, y, w: 4000, h: 2000, z: 0.1 }));
    for (const p of [at(0, 0), at(1234, 0), at(-900, 777)]) expect(p).toBeCloseTo(Math.round(p));
  });
});

describe("vue de loin", () => {
  it("usesThumb : vignette tant qu'elle n'est pas agrandie, jamais pour une petite image", () => {
    const page = { w: 1440, h: 900 };
    expect(usesThumb(page, 0.3, 1)).toBe(true);
    // 0,31 × 1,3 : la vue peut zoomer jusque-là avant le prochain rendu.
    expect(usesThumb(page, 0.31, 1)).toBe(false);
    expect(usesThumb(page, 0.3, 2)).toBe(false);
    expect(usesThumb({ w: 361, h: 200 }, 0.05, 1)).toBe(false);
  });

  it("isLabelHidden : seulement si le libellé reste caché jusqu'au prochain rendu", () => {
    for (const kind of ["s", "r", "h", "v", "t"] as const) {
      for (const z of [0.01, 0.05, 0.1, 0.2, 0.3, 0.4, 1])
        if (isLabelHidden(kind, z))
          for (const seen of [z, z * 1.29]) expect(zoomClasses(seen)[`z${kind}`]).toBe(true);
      expect(isLabelHidden(kind, 0.01)).toBe(true);
      expect(isLabelHidden(kind, 1)).toBe(false);
    }
    expect(isLabelHidden("g", 0.001)).toBe(false);
  });
});
