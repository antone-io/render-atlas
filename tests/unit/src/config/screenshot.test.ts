import { describe, expect, it } from "vitest";

import {
  DEFAULT_SCREENSHOT,
  matchesRoutePattern,
  screenshotFor,
} from "../../../../src/config/screenshot.js";
import type { AtlasConfig } from "../../../../src/config/types.js";
import { makeConfig } from "../../helpers.js";

/** Config volontairement fausse : le type est contourné, comme dans un fichier `.mjs`. */
const broken = (value: unknown) => () => makeConfig(value as Partial<AtlasConfig>);

describe("matchesRoutePattern", () => {
  it("matches an exact canonical route", () => {
    expect(matchesRoutePattern("/projects/[slug]", "/projects/[slug]")).toBe(true);
    expect(matchesRoutePattern("/projects", "/projects/[slug]")).toBe(false);
  });

  it("matches a page and its child pages with /*", () => {
    expect(matchesRoutePattern("/admin/*", "/admin")).toBe(true);
    expect(matchesRoutePattern("/admin/*", "/admin/users/[id]")).toBe(true);
    expect(matchesRoutePattern("/admin/*", "/admin-view")).toBe(false);
  });

  it("matches every route with /*", () => {
    expect(matchesRoutePattern("/*", "/")).toBe(true);
    expect(matchesRoutePattern("/*", "/about")).toBe(true);
  });
});

describe("screenshotFor", () => {
  it("gives the defaults without settings", () => {
    expect(screenshotFor("/", makeConfig())).toEqual(DEFAULT_SCREENSHOT);
  });

  it("applies screenshot, then the matching routes in order, and adds up hide", () => {
    const config = makeConfig({
      screenshot: { colorScheme: "dark", delayMs: 100, hide: [".chat"] },
      screenshotRoutes: {
        "/admin/*": { delayMs: 200, fullPage: false, hide: [".banner"] },
        "/admin/users": { delayMs: 300, fullPage: undefined },
        "/about": { delayMs: 900 },
      },
    });
    expect(screenshotFor("/admin/users", config)).toMatchObject({
      colorScheme: "dark",
      delayMs: 300,
      fullPage: false,
      hide: [".chat", ".banner"],
    });
    expect(screenshotFor("/", config)).toMatchObject({ delayMs: 100, hide: [".chat"] });
    // Les défauts partagés ne sont pas modifiés d'une route à l'autre.
    expect(DEFAULT_SCREENSHOT.hide).toEqual([]);
  });
});

describe("config checks", () => {
  it("names an unknown field and lists the known ones", () => {
    expect(broken({ screenshot: { fullpage: true } })).toThrow(
      "unknown field `screenshot.fullpage` (known: fullPage,",
    );
    expect(broken({ defaults: { locale: "fr" } })).toThrow("unknown field `defaults.locale`");
  });

  it("rejects a wrong value", () => {
    expect(broken({ screenshot: { colorScheme: "blue" } })).toThrow('"light" or "dark"');
    expect(broken({ screenshot: { delayMs: -1 } })).toThrow("milliseconds >= 0");
    expect(broken({ screenshot: { timeoutMs: 0 } })).toThrow("milliseconds > 0");
    expect(broken({ screenshot: { hide: ".chat" } })).toThrow("a list of selectors");
    expect(broken({ screenshot: [] })).toThrow("`screenshot` must be an object");
    expect(broken({ defaults: { locales: [] } })).toThrow("`defaults.locales`");
  });

  it("rejects an empty text in ignoreErrors: it would match every error", () => {
    expect(broken({ ignoreErrors: [""] })).toThrow("`ignoreErrors` must be a list of texts");
    expect(makeConfig().ignoreErrors).toEqual([]);
  });

  it("names the route of a wrong setting", () => {
    expect(broken({ screenshotRoutes: { "/about": { scroll: "yes" } } })).toThrow(
      '`screenshotRoutes["/about"].scroll` must be true or false',
    );
    expect(broken({ screenshotRoutes: { about: {} } })).toThrow("must start with /");
  });
});
