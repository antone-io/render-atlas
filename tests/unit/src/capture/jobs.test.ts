import { describe, expect, it } from "vitest";

import {
  buildJobs,
  expandRoute,
  fillPath,
  localeUrl,
  matchesOnly,
  matchTemplate,
  personaDir,
} from "../../../../src/capture/jobs.js";
import type { CaptureOptions } from "../../../../src/capture/options.js";
import type { AtlasConfig, AtlasRoute } from "../../../../src/config/types.js";
import { makeConfig } from "../../helpers.js";

describe("expandRoute", () => {
  it("keeps the segment name in the label for one value", async () => {
    const variants = await expandRoute("/projects/[slug]", async () => ["alpha"]);
    expect(variants).toEqual([{ values: { "[slug]": "alpha" }, label: ["projects", "_slug_"] }]);
  });

  it("puts each value in the label for several values", async () => {
    const variants = await expandRoute("/settings/[tab]", async () => ["profile", "billing"]);
    expect(variants).toEqual([
      { values: { "[tab]": "profile" }, label: ["settings", "profile"] },
      { values: { "[tab]": "billing" }, label: ["settings", "billing"] },
    ]);
  });

  it("removes non-word characters from a catch-all label", async () => {
    const variants = await expandRoute("/docs/[...slug]", async () => ["intro"]);
    expect(Array.isArray(variants) && variants[0]?.label).toEqual(["docs", "_slug_"]);
  });

  it("returns the skip of the resolver", async () => {
    expect(await expandRoute("/users/[id]", async () => ({ skip: "no user" }))).toEqual({
      skip: "no user",
    });
  });

  it("skips a segment with an empty list", async () => {
    expect(await expandRoute("/users/[id]", async () => [])).toEqual({ skip: "no value for [id]" });
  });

  it("returns one empty variant for the root", async () => {
    expect(await expandRoute("/", async () => [])).toEqual([{ values: {}, label: [] }]);
  });
});

describe("fillPath", () => {
  it("replaces the segments", () => {
    expect(fillPath("/projects/[slug]", { "[slug]": "alpha" })).toBe("/projects/alpha");
  });

  it("removes a segment with an empty value", () => {
    expect(fillPath("/docs/[[...slug]]/edit", { "[[...slug]]": "" })).toBe("/docs/edit");
  });

  it("keeps the trailing slash of the template", () => {
    expect(fillPath("/about/", {})).toBe("/about/");
    expect(fillPath("/a/[x]/", { "[x]": "b" })).toBe("/a/b/");
    expect(fillPath("/docs/[[...slug]]/", { "[[...slug]]": "" })).toBe("/docs/");
  });

  it("returns / when nothing is left", () => {
    expect(fillPath("/[[...slug]]/", { "[[...slug]]": "" })).toBe("/");
    expect(fillPath("/[[...slug]]", { "[[...slug]]": "" })).toBe("/");
    expect(fillPath("/", {})).toBe("/");
  });
});

describe("localeUrl", () => {
  const base = "http://app.localhost";
  const locales = ["fr", "en"];

  it("as-needed: no prefix for the default locale only", () => {
    expect(localeUrl(base, "fr", "/about", { locales, localePrefix: "as-needed" })).toBe(
      `${base}/about`,
    );
    expect(localeUrl(base, "en", "/about", { locales, localePrefix: "as-needed" })).toBe(
      `${base}/en/about`,
    );
  });

  it("always: prefix for every locale, no trailing slash on the root", () => {
    expect(localeUrl(base, "fr", "/about", { locales, localePrefix: "always" })).toBe(
      `${base}/fr/about`,
    );
    expect(localeUrl(base, "fr", "/", { locales, localePrefix: "always" })).toBe(`${base}/fr`);
  });

  it("never: no prefix", () => {
    expect(localeUrl(base, "en", "/about", { locales, localePrefix: "never" })).toBe(
      `${base}/about`,
    );
  });

  it("never prefixes the locale default", () => {
    expect(
      localeUrl(base, "default", "/about", { locales: ["default"], localePrefix: "always" }),
    ).toBe(`${base}/about`);
  });
});

describe("matchesOnly", () => {
  it("matches everything without a filter", () => {
    expect(matchesOnly("/about", "")).toBe(true);
  });

  it("matches a part of the route", () => {
    expect(matchesOnly("/projects/[slug]", "projects")).toBe(true);
    expect(matchesOnly("/about", "projects")).toBe(false);
  });

  it("matches the exact route with $", () => {
    expect(matchesOnly("/projects", "/projects$")).toBe(true);
    expect(matchesOnly("/projects/[slug]", "/projects$")).toBe(false);
  });

  it("accepts several filters", () => {
    expect(matchesOnly("/about", "/projects$,about")).toBe(true);
  });

  it("reduces a pasted URL to its path and ignores the trailing slash", () => {
    expect(matchesOnly("/projects/acme/", "http://app.localhost/projects/acme/")).toBe(true);
    expect(matchesOnly("/projects/acme", "http://app.localhost/projects/acme/$")).toBe(true);
    expect(matchesOnly("/about", "http://app.localhost/projects/acme")).toBe(false);
  });
});

describe("matchTemplate", () => {
  it("reads the segment values in a real path", () => {
    expect(
      matchTemplate("/annotations/[slug]/parametres", "/annotations/acme-2/parametres/"),
    ).toEqual({ "[slug]": "acme-2" });
  });

  it("returns null when a static segment or the length differs", () => {
    expect(matchTemplate("/annotations/[slug]/parametres", "/annotations/acme/general")).toBeNull();
    expect(matchTemplate("/annotations/[slug]", "/annotations/acme/parametres")).toBeNull();
  });

  it("with prefix, matches the sub-pages of the path too", () => {
    expect(
      matchTemplate("/annotations/[slug]/parametres/general", "/annotations/acme/parametres", {
        prefix: true,
      }),
    ).toEqual({ "[slug]": "acme" });
    expect(
      matchTemplate("/annotations/[slug]/parametres/general", "/annotations/acme/parametres"),
    ).toBeNull();
    expect(
      matchTemplate("/annotations/[slug]", "/annotations/acme/parametres", { prefix: true }),
    ).toBeNull();
  });

  it("does not handle catch-all segments", () => {
    expect(matchTemplate("/docs/[...path]", "/docs/a")).toBeNull();
  });
});

describe("buildJobs", () => {
  const options: CaptureOptions = {
    only: "",
    locales: ["default"],
    viewports: ["desktop"],
    workers: 1,
    scale: 2,
    states: null,
    scenarios: false,
    personas: [],
  };

  async function run(
    routes: AtlasRoute[],
    config: Partial<AtlasConfig> = {},
    opts: Partial<CaptureOptions> = {},
  ) {
    return buildJobs({
      config: makeConfig(config),
      options: { ...options, ...opts },
      routes,
      data: {},
      session: null,
    });
  }

  it("makes one job per route, locale and viewport", async () => {
    const { jobs } = await run(
      [{ path: "/" }, { path: "/about" }],
      {},
      { viewports: ["desktop", "mobile"] },
    );
    expect(jobs.map((j) => `${j.routeKey} ${j.viewport} ${j.url}`)).toEqual([
      "index desktop http://app.localhost/",
      "index mobile http://app.localhost/",
      "about desktop http://app.localhost/about",
      "about mobile http://app.localhost/about",
    ]);
  });

  it("skips the routes of skipRoutes with their reason", async () => {
    const { jobs, skipped } = await run([{ path: "/reset" }], {
      skipRoutes: { "/reset": "token required" },
    });
    expect(jobs).toEqual([]);
    expect(skipped).toEqual([{ route: "/reset", reason: "token required" }]);
  });

  it("marks the guest routes", async () => {
    const { jobs } = await run([{ path: "/login" }, { path: "/" }], { guestRoutes: ["/login"] });
    expect(jobs.map((j) => [j.route, j.guest])).toEqual([
      ["/login", true],
      ["/", false],
    ]);
  });

  it("skips a dynamic route when segments is absent", async () => {
    const { jobs, skipped } = await run([{ path: "/projects/[slug]" }]);
    expect(jobs).toEqual([]);
    expect(skipped).toEqual([
      { route: "/projects/[slug]", reason: "no value for [slug] (config.segments)" },
    ]);
  });

  it("fills a dynamic route with segments", async () => {
    const { jobs } = await run([{ path: "/projects/[slug]" }], {
      segments: (segment, { route }) =>
        segment === "[slug]" && route === "/projects/[slug]" ? ["alpha"] : undefined,
    });
    expect(jobs).toMatchObject([
      { routeKey: "projects/_slug_", url: "http://app.localhost/projects/alpha" },
    ]);
  });

  it("keeps one job for two routes on the same URL", async () => {
    const { jobs } = await run([{ path: "/" }, { path: "/home", localized: { default: "/" } }]);
    expect(jobs.map((j) => j.route)).toEqual(["/"]);
  });

  it("uses the localized path of each locale", async () => {
    const { jobs } = await run(
      [{ path: "/about", localized: { fr: "/a-propos", en: "/about" } }],
      { locales: ["fr", "en"] },
      { locales: ["fr", "en"] },
    );
    expect(jobs.map((j) => [j.locale, j.routeKey, j.url])).toEqual([
      ["fr", "about", "http://app.localhost/a-propos"],
      ["en", "about", "http://app.localhost/en/about"],
    ]);
  });

  it("applies --only", async () => {
    const { jobs } = await run([{ path: "/" }, { path: "/about" }], {}, { only: "/about$" });
    expect(jobs.map((j) => j.route)).toEqual(["/about"]);
  });

  it("captures the page of a pasted URL with the values of the URL", async () => {
    const { jobs } = await run(
      [
        {
          path: "/sites/[slug]/settings",
          localized: { en: "/en-sites/[slug]/settings", default: "/annotations/[slug]/parametres" },
        },
        { path: "/" },
      ],
      { segments: () => ["first-site"] },
      { only: "http://app.localhost/annotations/visiontech-2/parametres/" },
    );
    expect(jobs.map((j) => [j.url, j.routeKey])).toEqual([
      ["http://app.localhost/annotations/visiontech-2/parametres", "sites/_slug_/settings"],
    ]);
  });

  it("captures the sub-pages of a pasted URL, the page alone with a final $", async () => {
    const routes = [
      { path: "/annotations/[slug]/parametres" },
      { path: "/annotations/[slug]/parametres/general" },
      { path: "/annotations/[slug]/parametres/[tab]" },
      { path: "/annotations/[slug]" },
    ];
    const segments = (s: string) => (s === "[tab]" ? ["members"] : ["first-site"]);
    const url = "http://app.localhost/annotations/visiontech-2/parametres/";
    const all = await run(routes, { segments }, { only: url });
    expect(all.jobs.map((j) => j.url)).toEqual([
      "http://app.localhost/annotations/visiontech-2/parametres",
      "http://app.localhost/annotations/visiontech-2/parametres/general",
      "http://app.localhost/annotations/visiontech-2/parametres/members",
    ]);
    const exact = await run(routes, { segments }, { only: `${url}$` });
    expect(exact.jobs.map((j) => j.url)).toEqual([
      "http://app.localhost/annotations/visiontech-2/parametres",
    ]);
  });

  it("gives each page its own file when --only names several pages of a route", async () => {
    const { jobs } = await run(
      [{ path: "/projects/[slug]" }, { path: "/projects/[slug]/settings" }],
      { segments: () => ["first"] },
      { only: "/projects/acme,/projects/beta$" },
    );
    expect(jobs.map((j) => [j.url, j.routeKey])).toEqual([
      ["http://app.localhost/projects/acme", "projects/acme"],
      ["http://app.localhost/projects/beta", "projects/beta"],
      ["http://app.localhost/projects/acme/settings", "projects/_slug_/settings"],
    ]);
  });

  it("matches --only on the real page path of a dynamic route", async () => {
    const { jobs, skipped } = await run(
      [{ path: "/" }, { path: "/projects/[slug]/settings/" }, { path: "/team/[id]" }],
      { segments: (s) => (s === "[slug]" ? ["acme"] : undefined) },
      { only: "http://app.localhost/projects/acme/settings/" },
    );
    expect(jobs.map((j) => j.url)).toEqual(["http://app.localhost/projects/acme/settings/"]);
    // Route sans valeur qui ne correspond pas au filtre : pas dans la liste des pages sautées.
    expect(skipped).toEqual([]);
  });
});

describe("buildJobs with a persona", () => {
  const options: CaptureOptions = {
    only: "",
    locales: ["default"],
    viewports: ["desktop"],
    workers: 1,
    scale: 2,
    states: null,
    scenarios: false,
    personas: ["agence"],
  };

  it("marks each job with the persona and passes it to segments", async () => {
    const seen: unknown[] = [];
    const config = makeConfig({
      segments: (_segment, context) => {
        seen.push(context.persona);
        return ["acme"];
      },
    });
    const persona = { id: "agence", email: "agence@app.test" };
    const { jobs } = await buildJobs({
      config,
      options,
      routes: [{ path: "/" }, { path: "/projects/[slug]" }],
      data: {},
      session: null,
      persona,
    });
    expect(jobs.map((j) => j.persona)).toEqual(["agence", "agence"]);
    expect(seen).toEqual([persona]);
    expect(personaDir(jobs[0]!)).toEqual(["agence"]);
  });

  it("adds no persona field without a persona", async () => {
    const { jobs } = await buildJobs({ config: makeConfig(), options, routes: [{ path: "/" }], data: {}, session: null });
    expect(jobs[0]).not.toHaveProperty("persona");
    expect(personaDir(jobs[0]!)).toEqual([]);
  });
});
