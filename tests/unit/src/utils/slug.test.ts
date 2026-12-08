import { describe, expect, it } from "vitest";

import { toSlug } from "../../../../src/utils/slug.js";

describe("toSlug", () => {
  it("makes lowercase words joined by dashes", () => {
    expect(toSlug("My Great Project")).toBe("my-great-project");
  });

  it("removes accents", () => {
    expect(toSlug("Café Crème à Noël")).toBe("cafe-creme-a-noel");
  });

  it("removes dashes at the start and the end", () => {
    expect(toSlug("  --Hello, World!--  ")).toBe("hello-world");
  });

  it("returns an empty string without letters or digits", () => {
    expect(toSlug("!!!")).toBe("");
  });
});
