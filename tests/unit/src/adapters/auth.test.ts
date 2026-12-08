import { describe, expect, it } from "vitest";

import { combineAuth, cookieAuth, localStorageAuth } from "../../../../src/adapters/auth.js";

const context = { baseUrl: "http://app.localhost:3000" };
const session = { token: "abc" };

describe("localStorageAuth", () => {
  it("stores an object as JSON", () => {
    const auth = localStorageAuth("auth", (s, data) => ({ token: s?.token, user: data.user }));
    expect(auth(session, { user: "ana" }, context)).toEqual({
      localStorage: [{ name: "auth", value: JSON.stringify({ token: "abc", user: "ana" }) }],
    });
  });

  it("stores a string as it is", () => {
    const auth = localStorageAuth("token", (s) => String(s?.token));
    expect(auth(session, {}, context).localStorage).toEqual([{ name: "token", value: "abc" }]);
  });
});

describe("cookieAuth", () => {
  it("sets the cookie on the host of baseUrl with safe defaults", () => {
    const auth = cookieAuth({ name: "sid", value: (s) => String(s?.token) });
    expect(auth(session, {}, context).cookies).toEqual([
      { name: "sid", value: "abc", domain: "app.localhost", expires: -1, httpOnly: true, sameSite: "Lax" },
    ]);
  });

  it("adds the other domains once", () => {
    const auth = cookieAuth({
      name: "sid",
      value: () => "abc",
      domains: ["api.localhost", "app.localhost"],
      expires: () => 2_000_000_000,
      httpOnly: false,
    });
    const cookies = auth(null, {}, context).cookies ?? [];
    expect(cookies.map((c) => c.domain)).toEqual(["app.localhost", "api.localhost"]);
    expect(cookies[0]).toMatchObject({ expires: 2_000_000_000, httpOnly: false });
  });
});

describe("combineAuth", () => {
  it("joins the cookies and the localStorage entries", () => {
    const auth = combineAuth(
      cookieAuth({ name: "sid", value: () => "abc" }),
      localStorageAuth("token", () => "abc"),
    );
    const state = auth(session, {}, context);
    expect(state.cookies?.map((c) => c.name)).toEqual(["sid"]);
    expect(state.localStorage).toEqual([{ name: "token", value: "abc" }]);
  });

  it("returns empty lists without parts", () => {
    expect(combineAuth()(null, {}, context)).toEqual({ cookies: [], localStorage: [] });
  });
});
