import { describe, expect, it } from "vitest";

import { bodyProblem, checkMocks, mocksProblems } from "../../../../src/capture/mocks/registry.js";
import type { Mocks } from "../../../../src/capture/mocks/types.js";

describe("mocksProblems", () => {
  it("accepts GraphQL and REST mocks, fixed or function", () => {
    expect(
      mocksProblems({
        GetInvitation: { data: { invitation: { id: "1" } } },
        GetBroken: { errors: [{ message: "expired" }] },
        GetSites: (real: unknown) => real,
        "GET /api/sites": [],
        "GET /api/me": (real: unknown) => real,
        "POST /api/sites": { id: 1 },
      }),
    ).toEqual([]);
    expect(mocksProblems(undefined)).toEqual([]);
  });

  it("refuses a bad key: lower case method, query string, missing path", () => {
    for (const key of ["get /api/sites", "GET /api/sites?page=1", "/api/sites", "GET api", ""])
      expect(mocksProblems({ [key]: {} })[0]).toContain(`mock "${key}": the key must be`);
  });

  it("refuses a GraphQL body without data or errors, and a body that is not JSON", () => {
    expect(mocksProblems({ GetSite: { site: null } })).toEqual([
      'mock "GetSite": a GraphQL response needs { data: … } or { errors: […] }',
    ]);
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(mocksProblems({ "GET /api/a": loop })[0]).toContain("must be JSON data");
    expect(mocksProblems({ "GET /api/a": undefined })[0]).toContain("no response body");
    expect(mocksProblems([])).toEqual(["mocks must be an object"]);
  });

  it("refuses a function for a REST write", () => {
    expect(mocksProblems({ "DELETE /api/sites/1": () => ({}) })[0]).toContain(
      "a write needs fixed data",
    );
  });
});

describe("bodyProblem", () => {
  it("explains a function that returned nothing", () => {
    expect(bodyProblem("GetSite", undefined)).toBe("no response body");
    expect(bodyProblem("GET /api/count", 3)).toBeNull();
  });
});

describe("checkMocks", () => {
  it("names the route and the mock in the error", () => {
    expect(checkMocks(undefined)).toEqual({});
    expect(() => checkMocks({ "/invite/[token]": { "Get Site": {} } })).toThrow(
      'Config: `mocks["/invite/[token]"]`: mock "Get Site"',
    );
    expect(() => checkMocks({ invite: {} })).toThrow('starts with / (got "invite")');
    expect(() => checkMocks([] as unknown as Record<string, Mocks>)).toThrow("must be an object");
  });
});
