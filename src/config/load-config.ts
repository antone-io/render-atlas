import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { checkMocks } from "../capture/mocks/registry.js";
import { checkDefaults, checkScreenshot, checkScreenshotRoutes, checkTextList } from "./screenshot.js";
import type { AtlasConfig, Persona, SourcesSettings, Viewport } from "./types.js";

export const CONFIG_FILES = [
  "render-atlas.config.mjs",
  "render-atlas.config.js",
  "render-atlas.config.ts",
  "render-atlas.config.mts",
];

export const DEFAULT_VIEWPORTS: Record<string, Viewport> = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

export type ResolvedConfig = Required<
  Omit<AtlasConfig, "session" | "data" | "segments" | "auth" | "allowedHosts" | "messages">
> &
  Pick<AtlasConfig, "session" | "data" | "segments" | "auth" | "allowedHosts" | "messages"> & {
    /** Dossier du fichier de config : base des chemins relatifs. */
    root: string;
    /** Chemin absolu du fichier de config. */
    file: string;
  };

/** Trouve le fichier de config : chemin donné, sinon un des noms connus dans `cwd`. */
export function findConfigFile(cwd: string, explicit?: string): string {
  if (explicit) {
    const file = path.resolve(cwd, explicit);
    if (!existsSync(file)) throw new Error(`Config file not found: ${file}`);
    return file;
  }
  for (const name of CONFIG_FILES) {
    const file = path.join(cwd, name);
    if (existsSync(file)) return file;
  }
  throw new Error(`No config file found in ${cwd} (${CONFIG_FILES.join(", ")})`);
}

const PERSONA_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** `personas` : liste d'objets aux `id` kebab-case uniques. Absent : liste vide. */
function checkPersonas(value: unknown): Persona[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("Config: `personas` must be a list");
  const seen = new Set<string>();
  for (const persona of value as unknown[]) {
    const id = (persona as Persona | null)?.id;
    if (typeof id !== "string" || !PERSONA_ID.test(id))
      throw new Error(`Config: persona id must be kebab-case (got ${JSON.stringify(id)})`);
    if (seen.has(id)) throw new Error(`Config: persona "${id}" is listed twice`);
    seen.add(id);
  }
  return value as Persona[];
}

/** `sources` : `false`, ou un dossier `app/` et une liste de chemins. */
function checkSources(value: unknown): SourcesSettings | false {
  if (value === undefined) return {};
  if (value === false) return false;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Config: `sources` must be an object or false");
  const { appDir, include } = value as SourcesSettings;
  if (appDir !== undefined && typeof appDir !== "string")
    throw new Error("Config: `sources.appDir` must be a path");
  return { ...(appDir ? { appDir } : {}), include: checkTextList(include, "sources.include") };
}

/** Vérifie la config et pose les valeurs par défaut. */
export function resolveConfig(config: AtlasConfig, file: string): ResolvedConfig {
  if (!config || typeof config !== "object") throw new Error("Config must export an object");
  if (typeof config.baseUrl !== "string") throw new Error("Config: `baseUrl` is required");
  new URL(config.baseUrl);
  if (!config.routes) throw new Error("Config: `routes` is required");
  const locales = config.locales?.length ? config.locales : ["default"];
  const viewports = config.viewports ?? DEFAULT_VIEWPORTS;
  if (!Object.keys(viewports).length) throw new Error("Config: `viewports` is empty");
  const root = path.dirname(file);
  return {
    ...config,
    baseUrl: config.baseUrl.replace(/\/$/, ""),
    outDir: path.resolve(root, config.outDir ?? "reports/screenshots"),
    locales,
    localePrefix: config.localePrefix ?? "as-needed",
    viewports,
    guestRoutes: config.guestRoutes ?? [],
    skipRoutes: config.skipRoutes ?? {},
    ignore: config.ignore ?? [],
    loading: config.loading ?? [],
    demoLoaders: config.demoLoaders ?? [],
    requests: config.requests ?? [],
    ignoreErrors: checkTextList(config.ignoreErrors, "ignoreErrors"),
    componentAttribute: config.componentAttribute ?? "data-component",
    scenarios: config.scenarios ?? {},
    mocks: checkMocks(config.mocks),
    allowWrites: config.allowWrites ?? [],
    statesFrames: config.statesFrames ?? false,
    sources: checkSources(config.sources),
    personas: checkPersonas(config.personas),
    defaults: checkDefaults(config.defaults),
    screenshot: checkScreenshot(config.screenshot),
    screenshotRoutes: checkScreenshotRoutes(config.screenshotRoutes),
    root,
    file,
  };
}

export async function loadConfig(cwd: string, explicit?: string): Promise<ResolvedConfig> {
  const file = findConfigFile(cwd, explicit);
  const mod = (await import(pathToFileURL(file).href)) as { default?: AtlasConfig };
  return resolveConfig(mod.default as AtlasConfig, file);
}
