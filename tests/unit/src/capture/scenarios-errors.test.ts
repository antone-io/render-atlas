import { describe, expect, it } from "vitest";

import {
  checkUrl,
  isGuardNoise,
  localizedPath,
  pathMatches,
  responseError,
  shortError,
  stepErrors,
} from "../../../../src/capture/scenarios/errors.js";

const config = {
  baseUrl: "http://localhost:3000",
  locales: ["en", "fr"],
  localePrefix: "as-needed" as const,
};
const START = "http://localhost:3000/fr/sites";

describe("checkUrl", () => {
  it("without navigate, fails on any other URL and ignores the hash", () => {
    const base = { startUrl: START, before: START, navigate: false };
    expect(checkUrl({ ...base, after: `${START}#top` })).toBeUndefined();
    expect(() => checkUrl({ ...base, after: "http://localhost:3000/fr/sites/1" })).toThrow(
      "navigated to /fr/sites/1",
    );
    expect(() => checkUrl({ ...base, after: `${START}?tab=2` })).toThrow("navigated to /fr/sites");
  });

  it("with navigate, returns the new path only when it changed", () => {
    const base = { startUrl: START, before: START, navigate: true };
    expect(checkUrl({ ...base, after: "http://localhost:3000/fr/sites/1" })).toBe("/fr/sites/1");
    expect(checkUrl({ ...base, after: `${START}?tab=2` })).toBeUndefined();
  });

  it("with navigate, refuses a host that is not allowed", () => {
    const base = { startUrl: START, before: START, navigate: true };
    expect(() => checkUrl({ ...base, after: "https://example.com/" })).toThrow("must be local");
    expect(checkUrl({ ...base, after: "http://app.test/a", allowedHosts: ["app.test"] })).toBe(
      "/a",
    );
    expect(() =>
      checkUrl({ ...base, after: "http://localhost:3000/a", allowedHosts: ["app.test"] }),
    ).toThrow("must be local");
  });
});

describe("localizedPath and pathMatches", () => {
  it("adds the locale prefix like the routes", () => {
    expect(localizedPath("/sites", "en", config)).toBe("/sites");
    expect(localizedPath("/sites", "fr", config)).toBe("/fr/sites");
    expect(localizedPath("/", "fr", config)).toBe("/fr");
  });

  it("compares a string path up to the trailing slash", () => {
    expect(pathMatches("/fr/sites/", "/sites", "fr", config)).toBe(true);
    expect(pathMatches("/sites", "/sites", "fr", config)).toBe(false);
    expect(pathMatches("/", "/", "en", config)).toBe(true);
  });

  it("tests a RegExp on the real path, also with the g flag", () => {
    const re = /^\/fr\/sites\/\d+$/g;
    expect(pathMatches("/fr/sites/12", re, "fr", config)).toBe(true);
    expect(pathMatches("/fr/sites/12", re, "fr", config)).toBe(true);
    expect(pathMatches("/fr/sites/new", re, "fr", config)).toBe(false);
  });
});

describe("step errors", () => {
  it("shortError keeps two lines and a bounded length", () => {
    expect(shortError("\nTypeError: x\n  at a\n  at b")).toBe("TypeError: x at a");
    expect(shortError("a".repeat(500))).toHaveLength(160);
  });

  it("responseError reads the HTTP status, then the GraphQL message", () => {
    expect(responseError({ status: 200, operation: "Me" })).toBeNull();
    expect(responseError({ status: 404, operation: "/api/x" })).toBe("/api/x: HTTP 404");
    expect(responseError({ status: 200, operation: "Me", graphqlMessage: "Forbidden" })).toBe(
      "Me: Forbidden",
    );
  });

  it("drops the noise of the write guard", () => {
    expect(isGuardNoise("Failed to load resource: net::ERR_BLOCKED_BY_CLIENT", false)).toBe(true);
    expect(isGuardNoise("TypeError: Failed to fetch", true)).toBe(true);
    expect(isGuardNoise("TypeError: Failed to fetch", false)).toBe(false);
    expect(isGuardNoise("ReferenceError: x is not defined", true)).toBe(false);
  });

  it("stepErrors filters, removes duplicates and bounds the list", () => {
    expect(
      stepErrors(["A", "A", "", "net::ERR_BLOCKED_BY_CLIENT", "Failed to fetch"], true),
    ).toEqual(["A"]);
    expect(
      stepErrors(
        Array.from({ length: 30 }, (_, i) => `e${i}`),
        false,
      ),
    ).toHaveLength(10);
    expect(stepErrors([], false)).toEqual([]);
  });
});
