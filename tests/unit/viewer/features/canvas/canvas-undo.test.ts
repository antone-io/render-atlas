import { describe, expect, it } from "vitest";

import { undoAction } from "../../../../../viewer/src/features/canvas/libs/undo.js";

const keys = (key: string, ...held: Array<"ctrlKey" | "metaKey" | "shiftKey" | "altKey">) => ({
  key,
  ctrlKey: held.includes("ctrlKey"),
  metaKey: held.includes("metaKey"),
  shiftKey: held.includes("shiftKey"),
  altKey: held.includes("altKey"),
});

describe("undoAction", () => {
  it("reads Ctrl or Cmd with Z and Y", () => {
    expect(undoAction(keys("z", "ctrlKey"))).toBe("undo");
    expect(undoAction(keys("z", "metaKey"))).toBe("undo");
    expect(undoAction(keys("y", "ctrlKey"))).toBe("redo");
    expect(undoAction(keys("Z", "ctrlKey", "shiftKey"))).toBe("redo");
  });

  it("leaves the other keys alone", () => {
    expect(undoAction(keys("z"))).toBeNull();
    expect(undoAction(keys("z", "ctrlKey", "altKey"))).toBeNull();
    expect(undoAction(keys("y", "ctrlKey", "shiftKey"))).toBeNull();
    expect(undoAction(keys("0", "ctrlKey"))).toBeNull();
  });
});
