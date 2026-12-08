import { describe, expect, it } from "vitest";

import { assertLocalUrl, isLocalHost } from "../../../../src/utils/local-url.js";

describe("isLocalHost", () => {
  it("accepts the local hosts by default", () => {
    for (const host of ["localhost", "127.0.0.1", "::1", "[::1]", "my-app.localhost"]) {
      expect(isLocalHost(host)).toBe(true);
    }
  });

  it("refuses a remote host by default", () => {
    expect(isLocalHost("example.com")).toBe(false);
    expect(isLocalHost("localhost.example.com")).toBe(false);
  });

  it("uses only the given list when there is one", () => {
    expect(isLocalHost("dev.test", ["dev.test"])).toBe(true);
    expect(isLocalHost("localhost", ["dev.test"])).toBe(false);
  });

  it("uses the default list when the given list is empty", () => {
    expect(isLocalHost("localhost", [])).toBe(true);
  });
});

describe("assertLocalUrl", () => {
  it("accepts a local URL", () => {
    expect(() => assertLocalUrl("http://app.localhost:3000/fr")).not.toThrow();
    expect(() => assertLocalUrl("http://[::1]:3000")).not.toThrow();
  });

  it("refuses a remote URL with the label in the message", () => {
    expect(() => assertLocalUrl("https://example.com", undefined, "graphql.url")).toThrow(
      "graphql.url must be local (localhost, *.localhost or allowedHosts), got example.com",
    );
  });
});
