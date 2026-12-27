import { describe, expect, it } from "vitest";

import { captureOptions, readFlags, variantKeys } from "../../../../src/capture/options.js";
import { makeConfig } from "../../helpers.js";

describe("readFlags", () => {
  it("reads --flag value and --flag=value", () => {
    const { flags, rest } = readFlags(["capture", "--only", "/about", "--locale=fr,en"]);
    expect(flags).toEqual({ only: "/about", locale: "fr,en" });
    expect(rest).toEqual(["capture"]);
  });

  it("keeps an equal sign inside the value", () => {
    expect(readFlags(["--only=/search?q=a"]).flags.only).toBe("/search?q=a");
  });

  it("reads --help without a value", () => {
    expect(readFlags(["--help"]).flags).toEqual({ help: "true" });
  });

  it("rejects an unknown option", () => {
    expect(() => readFlags(["--nope", "x"])).toThrow("Unknown option: --nope");
  });

  it("rejects an option without its value", () => {
    expect(() => readFlags(["--only"])).toThrow("--only needs a value");
  });

  it("reads --states, --scenarios and --no-serve as booleans", () => {
    expect(readFlags(["--states", "--scenarios", "--no-serve"]).flags).toMatchObject({
      states: "true",
      scenarios: "true",
      "no-serve": "true",
    });
  });
});

describe("captureOptions", () => {
  const config = makeConfig({
    locales: ["fr", "en"],
    viewports: { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } },
  });

  it("uses the first locale, desktop, scale 2 and 1 to 4 workers by default", () => {
    const options = captureOptions({}, config);
    expect(options).toMatchObject({ only: "", locales: ["fr"], viewports: ["desktop"], scale: 2 });
    expect(options.workers).toBeGreaterThanOrEqual(1);
    expect(options.workers).toBeLessThanOrEqual(4);
  });

  it("uses the first viewport when there is no desktop", () => {
    const tablet = makeConfig({ viewports: { tablet: { width: 768, height: 1024 } } });
    expect(captureOptions({}, tablet).viewports).toEqual(["tablet"]);
  });

  it("expands all", () => {
    const options = captureOptions({ locale: "all", viewport: "all" }, config);
    expect(options.locales).toEqual(["fr", "en"]);
    expect(options.viewports).toEqual(["desktop", "mobile"]);
  });

  it("reads a comma list", () => {
    expect(captureOptions({ locale: "en,fr" }, config).locales).toEqual(["en", "fr"]);
  });

  it("rejects an unknown locale or viewport", () => {
    expect(() => captureOptions({ locale: "de" }, config)).toThrow("--locale: fr, en or all");
    expect(() => captureOptions({ viewport: "tv" }, config)).toThrow(
      "--viewport: desktop, mobile or all",
    );
  });

  it("rejects a list with only commas", () => {
    expect(() => captureOptions({ locale: "," }, config)).toThrow("--locale");
  });

  it("reads --workers and --scale", () => {
    expect(captureOptions({ workers: "3", scale: "1" }, config)).toMatchObject({
      workers: 3,
      scale: 1,
    });
  });

  it("rejects an invalid --scale", () => {
    expect(() => captureOptions({ scale: "4" }, config)).toThrow("--scale: 1, 2 or 3");
    expect(() => captureOptions({ scale: "1.5" }, config)).toThrow("--scale");
  });

  it("rejects an invalid --workers", () => {
    expect(() => captureOptions({ workers: "0" }, config)).toThrow("--workers: integer >= 1");
    expect(() => captureOptions({ workers: "2.5" }, config)).toThrow("--workers");
    expect(() => captureOptions({ workers: "abc" }, config)).toThrow("--workers");
  });
});

describe("captureOptions --persona", () => {
  const config = makeConfig({
    personas: [{ id: "admin" }, { id: "free", label: "Free plan" }, { id: "agence" }],
  });

  it("picks the first persona by default", () => {
    expect(captureOptions({}, config).personas).toEqual(["admin"]);
  });

  it("reads all and a comma list", () => {
    expect(captureOptions({ persona: "all" }, config).personas).toEqual([
      "admin",
      "free",
      "agence",
    ]);
    expect(captureOptions({ persona: "agence,free" }, config).personas).toEqual(["agence", "free"]);
  });

  it("rejects an unknown persona", () => {
    expect(() => captureOptions({ persona: "root" }, config)).toThrow(
      "--persona: admin, free, agence or all",
    );
  });

  it("gives no persona and refuses --persona without personas in the config", () => {
    expect(captureOptions({}, makeConfig()).personas).toEqual([]);
    expect(() => captureOptions({ persona: "admin" }, makeConfig())).toThrow(
      "no `personas` in the config",
    );
  });

  it("reads --persona as a value flag", () => {
    expect(readFlags(["--persona", "all"]).flags).toEqual({ persona: "all" });
  });
});

describe("captureOptions with defaults in the config", () => {
  const config = makeConfig({
    locales: ["fr", "en"],
    personas: [{ id: "admin" }, { id: "free" }],
    defaults: {
      locales: "all",
      viewports: ["mobile"],
      personas: ["free"],
      workers: 2,
      scale: 1,
      statesMax: 10,
      statesTime: 30,
    },
  });

  it("uses them when the flag is missing", () => {
    expect(captureOptions({ states: "true" }, config)).toMatchObject({
      locales: ["fr", "en"],
      viewports: ["mobile"],
      personas: ["free"],
      workers: 2,
      scale: 1,
      states: { max: 10, timeoutMs: 30_000 },
    });
  });

  it("lets the flags win", () => {
    const flags = { locale: "en", viewport: "desktop", persona: "admin", workers: "3", scale: "2" };
    expect(captureOptions(flags, config)).toMatchObject({
      locales: ["en"],
      viewports: ["desktop"],
      personas: ["admin"],
      workers: 3,
      scale: 2,
    });
  });

  it("names the config field of an unknown value", () => {
    expect(() => captureOptions({}, makeConfig({ defaults: { viewports: ["tv"] } }))).toThrow(
      "Config: defaults.viewports: desktop, mobile or all",
    );
    expect(() => captureOptions({}, makeConfig({ defaults: { personas: "all" } }))).toThrow(
      "no `personas` in the config",
    );
  });
});

describe("captureOptions: --all", () => {
  const viewports = {
    desktop: { width: 1440, height: 900 },
    tablet: { width: 820, height: 1180 },
    mobile: { width: 390, height: 844 },
  };
  const config = makeConfig({
    locales: ["fr", "en"],
    viewports,
    personas: [{ id: "admin" }, { id: "free" }],
    defaults: { viewports: ["desktop"] },
    scenarios: { "/": [{ name: "a", title: "A", steps: [] }] },
  });
  const all = (argv: string[], from = config) =>
    captureOptions(readFlags(["--all", ...argv]).flags, from);

  it("takes every viewport, the states and the scenarios, not the locales nor the personas", () => {
    expect(all([])).toMatchObject({
      viewports: ["desktop", "tablet", "mobile"],
      states: { max: 40, timeoutMs: 120_000 },
      scenarios: true,
      locales: ["fr"],
      personas: ["admin"],
    });
  });

  it("skips the scenarios when the config has none", () => {
    expect(all([], makeConfig()).scenarios).toBe(false);
  });

  it("lets an explicit flag win", () => {
    const options = all([
      "--viewport",
      "mobile",
      "--locale",
      "all",
      "--persona=all",
      "--states-max=5",
    ]);
    expect(options).toMatchObject({
      viewports: ["mobile"],
      locales: ["fr", "en"],
      personas: ["admin", "free"],
      states: { max: 5 },
    });
  });
});

describe("captureOptions: --name", () => {
  const name = (value: string) => captureOptions({ name: value }, makeConfig()).name;

  it("keeps the text as written, trimmed; no field without the flag", () => {
    expect(name(" Refonte mobile #2 ")).toBe("Refonte mobile #2");
    expect(captureOptions({}, makeConfig())).not.toHaveProperty("name");
  });

  it("refuses a name that is empty, too long or on several lines", () => {
    expect(() => name("")).toThrow("--name: at least one letter");
    expect(() => name("../ !")).toThrow("--name: at least one letter");
    expect(() => name("a".repeat(81))).toThrow("--name: 80 characters max");
    expect(() => name("a\nb")).toThrow("--name: one line");
  });
});

describe("variantKeys", () => {
  it("reads the states of --variants, in order and once", () => {
    expect(variantKeys(readFlags(["--variants", "focus,hover,focus"]).flags.variants!)).toEqual([
      "hover",
      "focus",
    ]);
    expect(variantKeys("popup")).toEqual(["popup"]);
    expect(variantKeys("all")).toEqual([
      "hover",
      "focus",
      "active",
      "checked",
      "open",
      "popup",
      "tooltip",
    ]);
  });

  it("refuses an unknown or empty list", () => {
    for (const value of ["", "rest", "hover,nope"])
      expect(() => variantKeys(value), value).toThrow(
        "--variants: hover, focus, active, checked, open, popup, tooltip or all",
      );
  });
});
