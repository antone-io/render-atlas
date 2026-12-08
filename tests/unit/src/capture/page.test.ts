import { describe, expect, it } from "vitest";

import { firstLines, isWatched } from "../../../../src/capture/page.js";

describe("isWatched", () => {
  it("watches fetch and XHR by default", () => {
    expect(isWatched("http://app.localhost/api", "fetch", [])).toBe(true);
    expect(isWatched("http://app.localhost/api", "xhr", [])).toBe(true);
    expect(isWatched("http://app.localhost/logo.png", "image", [])).toBe(false);
  });

  it("watches only the URLs that contain a given part", () => {
    expect(isWatched("http://api.localhost/graphql", "fetch", ["/graphql"])).toBe(true);
    expect(isWatched("http://app.localhost/api/me", "fetch", ["/graphql"])).toBe(false);
    expect(isWatched("http://api.localhost/graphql", "other", ["/graphql"])).toBe(true);
  });
});

describe("firstLines", () => {
  it("keeps the first two lines that are not empty", () => {
    expect(firstLines("\n  Error: boom  \n\n  at Page (page.tsx:1)\n  at next")).toBe("Error: boom at Page (page.tsx:1)");
  });

  it("removes the console format markers", () => {
    expect(firstLines("Warning: %s failed %o")).toBe("Warning:  failed");
  });

  it("accepts a value that is not a string", () => {
    expect(firstLines(undefined)).toBe("undefined");
    expect(firstLines("")).toBe("");
  });
});
