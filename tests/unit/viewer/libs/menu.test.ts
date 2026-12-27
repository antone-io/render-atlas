import { describe, expect, it } from "vitest";

import { submenuPosition } from "../../../../viewer/src/libs/menu.js";

describe("submenuPosition", () => {
  const view = { width: 1000, height: 600 };
  const size = { width: 160, height: 200 };
  const place = (left: number, top: number, window = view) =>
    submenuPosition({ top }, { left, right: left + 180, top: 0 }, size, window);

  it("opens on the right, its first row in front of the parent row, without a gap", () => {
    expect(place(100, 300)).toEqual({ x: 276, y: 295 });
  });

  it("opens on the left when the right has no room", () => {
    expect(place(800, 300)).toEqual({ x: 644, y: 295 });
  });

  it("stays in the window, at the bottom and on a narrow screen", () => {
    expect(place(100, 580).y).toBe(390);
    expect(place(100, 300, { width: 320, height: 150 })).toEqual({ x: 160, y: 0 });
  });
});
