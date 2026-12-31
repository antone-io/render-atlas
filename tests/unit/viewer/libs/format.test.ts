import { describe, expect, it } from "vitest";

import { countText, formatDate } from "../../../../viewer/src/libs/format.js";

describe("formatDate", () => {
  it("rend une chaîne vide sans date", () => {
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("")).toBe("");
  });

  it("garde le texte brut d'une date invalide", () => {
    expect(formatDate("not a date")).toBe("not a date");
  });

  it("met en forme une date valide", () => {
    const out = formatDate("2026-03-04T10:20:00Z");
    expect(out).not.toBe("2026-03-04T10:20:00Z");
    expect(out).toContain("2026");
  });
});

describe("countText", () => {
  it("accorde le mot avec le nombre", () => {
    expect(countText(0)).toBe("0 images");
    expect(countText(1)).toBe("1 image");
    expect(countText(318)).toBe("318 images");
  });
});
