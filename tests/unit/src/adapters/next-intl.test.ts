import { afterEach, describe, expect, it } from "vitest";

import { nextIntlRoutes, parsePathnames } from "../../../../src/adapters/next-intl.js";
import { makeTempDir, writeFile } from "../../helpers.js";

describe("parsePathnames", () => {
  it("reads a plain string value", () => {
    expect(parsePathnames(`pathnames: { "/": "/", "/about": "/about" }`)).toEqual({ "/": "/", "/about": "/about" });
  });

  it("reads an object of locales", () => {
    const source = `export const routing = defineRouting({
  locales: ["fr", "en"],
  pathnames: {
    "/about": { fr: "/a-propos", en: "/about" },
    "/projects/[slug]": { "fr": "/projets/[slug]", "en": "/projects/[slug]" },
  },
});`;
    expect(parsePathnames(source)).toEqual({
      "/about": { fr: "/a-propos", en: "/about" },
      "/projects/[slug]": { fr: "/projets/[slug]", en: "/projects/[slug]" },
    });
  });

  it("reads single quotes", () => {
    expect(parsePathnames(`pathnames: { '/contact': { fr: '/contact-fr' } }`)).toEqual({
      "/contact": { fr: "/contact-fr" },
    });
  });

  it("ignores keys that are not routes", () => {
    const source = `defineRouting({ defaultLocale: "fr", pathnames: { "/": "/", localePrefix: "as-needed" } })`;
    expect(parsePathnames(source)).toEqual({ "/": "/" });
  });

  it("ignores what comes before pathnames", () => {
    expect(parsePathnames(`const x = { "/before": "/before" }; pathnames: { "/after": "/after" }`)).toEqual({
      "/after": "/after",
    });
  });

  it("returns an empty object without pathnames", () => {
    expect(parsePathnames(`export const routing = { locales: ["fr"] }`)).toEqual({});
  });
});

describe("nextIntlRoutes", () => {
  let cleanup = () => {};
  afterEach(() => cleanup());

  function setup() {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    writeFile(
      tmp.dir,
      "src/i18n/routing.ts",
      `pathnames: { "/": "/", "/about": { fr: "/a-propos", en: "/about" } }`,
    );
    writeFile(tmp.dir, "src/app/[locale]/page.tsx");
    writeFile(tmp.dir, "src/app/[locale]/about/page.tsx");
    writeFile(tmp.dir, "src/app/[locale]/legal/page.tsx");
    return tmp.dir;
  }

  it("reads the routes of the routing file", () => {
    const root = setup();
    expect(nextIntlRoutes()({ root })).toEqual([
      { path: "/", localized: undefined },
      { path: "/about", localized: { fr: "/a-propos", en: "/about" } },
    ]);
  });

  it("adds the pages of appDir missing from the routing file", () => {
    const root = setup();
    expect(nextIntlRoutes("src/i18n/routing.ts", { appDir: "src/app/[locale]" })({ root })).toEqual([
      { path: "/", localized: undefined },
      { path: "/about", localized: { fr: "/a-propos", en: "/about" } },
      { path: "/legal" },
    ]);
  });
});
