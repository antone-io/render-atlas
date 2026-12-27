import { describe, expect, it } from "vitest";

import { graphqlOperations, writeBlockReason } from "../../../../src/capture/scenarios/guard.js";
import { fitClip } from "../../../../src/capture/scenarios/steps.js";

const gql = (query: string, operationName?: string) => JSON.stringify({ query, operationName });
const API = "http://api.localhost/graphql";

describe("graphqlOperations", () => {
  it("reads a single operation and a batch", () => {
    expect(graphqlOperations(gql("query Me { me { id } }", "Me"))).toEqual([
      { name: "Me", mutation: false },
    ]);
    expect(
      graphqlOperations(
        JSON.stringify([
          { query: "# note\nmutation A { a }", operationName: "A" },
          { query: "{ b }" },
        ]),
      ),
    ).toEqual([
      { name: "A", mutation: true },
      { name: "?", mutation: false },
    ]);
  });

  it("sees a mutation written after a fragment", () => {
    const body = gql("fragment F on Site { id }\nmutation A { a { ...F } }", "A");
    expect(graphqlOperations(body)).toEqual([{ name: "A", mutation: true }]);
    const read = gql("fragment F on Log { mutation } query B { b { ...F } }", "B");
    expect(graphqlOperations(read)).toEqual([{ name: "B", mutation: false }]);
  });

  it("returns null for a body that is not GraphQL", () => {
    expect(graphqlOperations("a=1&b=2")).toBeNull();
    expect(graphqlOperations(JSON.stringify({ name: "x" }))).toBeNull();
    expect(graphqlOperations(JSON.stringify({ query: "red shoes" }))).toBeNull();
    expect(graphqlOperations(null)).toBeNull();
  });
});

describe("writeBlockReason", () => {
  it("lets reads pass", () => {
    expect(writeBlockReason({ method: "GET", url: "http://app.localhost/api/sites" })).toBeNull();
    expect(
      writeBlockReason({
        method: "POST",
        url: API,
        body: gql("query Sites { sites { id } }", "Sites"),
      }),
    ).toBeNull();
  });

  it("blocks mutations and other writes", () => {
    expect(
      writeBlockReason({
        method: "POST",
        url: API,
        body: gql("mutation DeleteSite { a }", "DeleteSite"),
      }),
    ).toBe("mutation DeleteSite");
    expect(
      writeBlockReason({ method: "POST", url: "http://app.localhost/api/sites", body: "{}" }),
    ).toBe("POST /api/sites");
    expect(writeBlockReason({ method: "delete", url: "http://app.localhost/api/sites/1" })).toBe(
      "DELETE /api/sites/1",
    );
    expect(writeBlockReason({ method: "POST", url: API, body: "--boundary multipart" })).toBe(
      "POST /graphql",
    );
  });

  it("allows the listed operations and URL paths only", () => {
    const allow = ["RefreshToken", "/broadcasting/auth"];
    expect(
      writeBlockReason(
        { method: "POST", url: API, body: gql("mutation RefreshToken { a }", "RefreshToken") },
        allow,
      ),
    ).toBeNull();
    expect(
      writeBlockReason(
        { method: "POST", url: "http://api.localhost/broadcasting/auth", body: "x" },
        allow,
      ),
    ).toBeNull();
    expect(
      writeBlockReason(
        { method: "POST", url: API, body: gql("mutation Save { a }", "Save") },
        allow,
      ),
    ).toBe("mutation Save");
    // Un nom d'opération n'ouvre pas une URL qui le contient.
    expect(
      writeBlockReason(
        { method: "POST", url: "http://app.localhost/RefreshToken", body: "x" },
        allow,
      ),
    ).toBe("POST /RefreshToken");
  });
});

describe("fitClip", () => {
  const viewport = { width: 1000, height: 800 };

  it("frames all the boxes with a margin, inside the screen", () => {
    expect(
      fitClip(
        [
          { x: 100, y: 100, width: 50, height: 20 },
          { x: 300, y: 200, width: 10, height: 10 },
        ],
        viewport,
      ),
    ).toEqual({
      x: 84,
      y: 84,
      width: 242,
      height: 142,
    });
    expect(fitClip([{ x: 0, y: 790, width: 1000, height: 50 }], viewport)).toEqual({
      x: 0,
      y: 774,
      width: 1000,
      height: 26,
    });
  });

  it("keeps a fixed height centred on the boxes", () => {
    expect(fitClip([{ x: 100, y: 400, width: 100, height: 20 }], viewport, 200)).toEqual({
      x: 84,
      y: 310,
      width: 132,
      height: 200,
    });
    expect(fitClip([{ x: 100, y: 10, width: 100, height: 20 }], viewport, 200)).toEqual({
      x: 84,
      y: 0,
      width: 132,
      height: 200,
    });
  });

  it("throws without a box on screen", () => {
    expect(() => fitClip([], viewport)).toThrow("no target on screen");
    expect(() => fitClip([{ x: 2000, y: 0, width: 10, height: 10 }], viewport)).toThrow(
      "target is off screen",
    );
  });
});
