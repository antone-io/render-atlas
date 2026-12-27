import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { DEFAULT_VIEWPORTS, findConfigFile, resolveConfig } from "../../../../src/config/load-config.js";
import type { AtlasConfig } from "../../../../src/config/types.js";
import { makeTempDir, writeFile } from "../../helpers.js";

describe("resolveConfig", () => {
  const file = "/project/render-atlas.config.mjs";

  it("sets the default values", () => {
    const config = resolveConfig({ baseUrl: "http://app.localhost", routes: [] }, file);
    expect(config).toMatchObject({
      locales: ["default"],
      localePrefix: "as-needed",
      viewports: DEFAULT_VIEWPORTS,
      outDir: "/project/reports/screenshots",
      guestRoutes: [],
      skipRoutes: {},
      ignore: [],
      loading: [],
      demoLoaders: [],
      requests: [],
      statesFrames: false,
      mocks: {},
      root: "/project",
      file,
    });
  });

  it("keeps statesFrames when set", () => {
    expect(resolveConfig({ baseUrl: "http://app.localhost", routes: [], statesFrames: true }, file).statesFrames).toBe(true);
  });

  it("uses default when locales is empty", () => {
    expect(resolveConfig({ baseUrl: "http://app.localhost", routes: [], locales: [] }, file).locales).toEqual([
      "default",
    ]);
  });

  it("requires baseUrl", () => {
    expect(() => resolveConfig({ routes: [] } as unknown as AtlasConfig, file)).toThrow("`baseUrl` is required");
  });

  it("rejects an invalid baseUrl", () => {
    expect(() => resolveConfig({ baseUrl: "not a url", routes: [] }, file)).toThrow();
  });

  it("requires routes", () => {
    expect(() => resolveConfig({ baseUrl: "http://app.localhost" } as AtlasConfig, file)).toThrow(
      "`routes` is required",
    );
  });

  it("rejects empty viewports", () => {
    expect(() => resolveConfig({ baseUrl: "http://app.localhost", routes: [], viewports: {} }, file)).toThrow(
      "`viewports` is empty",
    );
  });

  it("removes the trailing slash of baseUrl", () => {
    expect(resolveConfig({ baseUrl: "http://app.localhost/", routes: [] }, file).baseUrl).toBe("http://app.localhost");
  });

  it("resolves outDir from the config file folder", () => {
    const config = resolveConfig({ baseUrl: "http://app.localhost", routes: [], outDir: "../shots" }, file);
    expect(config.outDir).toBe(path.resolve("/shots"));
  });
});

describe("findConfigFile", () => {
  let cleanup = () => {};
  afterEach(() => cleanup());

  it("finds a known file name in the folder", () => {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    const file = writeFile(tmp.dir, "render-atlas.config.ts");
    expect(findConfigFile(tmp.dir)).toBe(file);
  });

  it("prefers .mjs to .ts", () => {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    writeFile(tmp.dir, "render-atlas.config.ts");
    const mjs = writeFile(tmp.dir, "render-atlas.config.mjs");
    expect(findConfigFile(tmp.dir)).toBe(mjs);
  });

  it("uses the explicit path, relative to the folder", () => {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    const file = writeFile(tmp.dir, "config/atlas.mjs");
    expect(findConfigFile(tmp.dir, "config/atlas.mjs")).toBe(file);
  });

  it("throws when the explicit path does not exist", () => {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    expect(() => findConfigFile(tmp.dir, "missing.mjs")).toThrow("Config file not found");
  });

  it("throws when the folder has no config file", () => {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    expect(() => findConfigFile(tmp.dir)).toThrow("No config file found");
  });
});

describe("resolveConfig mocks", () => {
  it("stops on a mock that is badly shaped", () => {
    const mocks = { "/invite/[token]": { GetInvitation: { invitation: null } } };
    expect(() =>
      resolveConfig({ baseUrl: "http://app.localhost", routes: [], mocks }, "/project/a.mjs"),
    ).toThrow('Config: `mocks["/invite/[token]"]`: mock "GetInvitation": a GraphQL response needs');
  });
});

describe("resolveConfig personas", () => {
  const file = "/project/render-atlas.config.mjs";
  const resolve = (personas: unknown) =>
    resolveConfig({ baseUrl: "http://app.localhost", routes: [], personas } as AtlasConfig, file);

  it("defaults to an empty list", () => {
    expect(resolve(undefined).personas).toEqual([]);
  });

  it("keeps the personas and their free fields", () => {
    const personas = [{ id: "admin" }, { id: "flow-annuel", label: "Flow", email: "a@b.test" }];
    expect(resolve(personas).personas).toEqual(personas);
  });

  it("rejects a non-list, a bad id and a repeated id", () => {
    expect(() => resolve({ id: "admin" })).toThrow("`personas` must be a list");
    expect(() => resolve([{ id: "Admin" }])).toThrow("kebab-case");
    expect(() => resolve([{ id: "a b" }])).toThrow("kebab-case");
    expect(() => resolve([{}])).toThrow("kebab-case");
    expect(() => resolve([{ id: "free" }, { id: "free" }])).toThrow('persona "free" is listed twice');
  });
});

describe("resolveConfig sources", () => {
  const resolve = (sources: unknown) =>
    resolveConfig(
      { baseUrl: "http://app.localhost", routes: [], sources } as AtlasConfig,
      "/project/a.mjs",
    ).sources;

  it("tracks the code by default, and can be turned off", () => {
    expect(resolve(undefined)).toEqual({});
    expect(resolve(false)).toBe(false);
    expect(resolve({ appDir: "web/app", include: ["content"] })).toEqual({
      appDir: "web/app",
      include: ["content"],
    });
  });

  it("stops on a bad value", () => {
    expect(() => resolve("src")).toThrow("`sources` must be an object or false");
    expect(() => resolve({ appDir: 1 })).toThrow("`sources.appDir` must be a path");
    expect(() => resolve({ include: "content" })).toThrow("sources.include");
  });
});
