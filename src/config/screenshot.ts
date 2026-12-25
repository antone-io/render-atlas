import type { CaptureDefaults, ScreenshotSettings } from "./types.js";

/** Réglages complets d'une capture, défauts posés. */
export type ResolvedScreenshot = Required<Omit<ScreenshotSettings, "colorScheme" | "waitFor">> &
  Pick<ScreenshotSettings, "colorScheme" | "waitFor">;

export const DEFAULT_SCREENSHOT: ResolvedScreenshot = {
  fullPage: true,
  scroll: false,
  delayMs: 0,
  // `next dev` chargé : premières réponses parfois vers 35-40 s.
  timeoutMs: 40_000,
  hide: [],
};

const isBoolean = (v: unknown) => typeof v === "boolean";
const isText = (v: unknown) => typeof v === "string" && v.trim() !== "";
const isTextList = (v: unknown) => Array.isArray(v) && v.every(isText);
const isMs = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isPositive = (v: unknown) => isMs(v) && v !== 0;
const isNames = (v: unknown) => v === "all" || (isTextList(v) && (v as string[]).length > 0);

type Rules = Record<string, [check: (value: unknown) => boolean, expected: string]>;

const SCREENSHOT_RULES: Required<Record<keyof ScreenshotSettings, Rules[string]>> = {
  fullPage: [isBoolean, "true or false"],
  colorScheme: [(v) => v === "light" || v === "dark", '"light" or "dark"'],
  waitFor: [isText, "a selector"],
  scroll: [isBoolean, "true or false"],
  delayMs: [isMs, "milliseconds >= 0"],
  timeoutMs: [isPositive, "milliseconds > 0"],
  hide: [isTextList, "a list of selectors"],
};

// Le détail (langue inconnue, limites) est vérifié par `captureOptions`, comme les flags.
const DEFAULTS_RULES: Required<Record<keyof CaptureDefaults, Rules[string]>> = {
  locales: [isNames, 'a list of names or "all"'],
  viewports: [isNames, 'a list of names or "all"'],
  personas: [isNames, 'a list of names or "all"'],
  workers: [isPositive, "a number"],
  scale: [isPositive, "a number"],
  statesMax: [isPositive, "a number"],
  statesTime: [isPositive, "a number"],
};

/** Champ inconnu (faute de frappe) ou mauvaise valeur : erreur qui nomme le champ. */
function checkFields(value: unknown, where: string, rules: Rules): void {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`Config: \`${where}\` must be an object`);
  for (const [key, field] of Object.entries(value)) {
    if (!Object.hasOwn(rules, key))
      throw new Error(
        `Config: unknown field \`${where}.${key}\` (known: ${Object.keys(rules).join(", ")})`,
      );
    const [check, expected] = rules[key]!;
    if (field !== undefined && !check(field))
      throw new Error(`Config: \`${where}.${key}\` must be ${expected}`);
  }
}

/** Liste de textes non vides : un texte vide correspondrait à tout. */
export function checkTextList(value: string[] | undefined, where: string): string[] {
  if (value === undefined) return [];
  if (!isTextList(value)) throw new Error(`Config: \`${where}\` must be a list of texts`);
  return value;
}

export function checkDefaults(value: CaptureDefaults | undefined): CaptureDefaults {
  if (value === undefined) return {};
  checkFields(value, "defaults", DEFAULTS_RULES);
  return value;
}

export function checkScreenshot(
  value: ScreenshotSettings | undefined,
  where = "screenshot",
): ScreenshotSettings {
  if (value === undefined) return {};
  checkFields(value, where, SCREENSHOT_RULES);
  return value;
}

export function checkScreenshotRoutes(
  value: Record<string, ScreenshotSettings> | undefined,
): Record<string, ScreenshotSettings> {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Config: `screenshotRoutes` must be an object");
  for (const [route, settings] of Object.entries(value)) {
    if (!route.startsWith("/"))
      throw new Error(`Config: \`screenshotRoutes\` key must start with / (got "${route}")`);
    checkScreenshot(settings, `screenshotRoutes["${route}"]`);
  }
  return value;
}

/** `/admin/*` : la page `/admin` et ses sous-pages. Sinon, route canonique exacte. */
export function matchesRoutePattern(pattern: string, route: string): boolean {
  if (!pattern.endsWith("/*")) return route === pattern;
  const base = pattern.slice(0, -2);
  return route === (base || "/") || route.startsWith(`${base}/`);
}

/** Réglages d'une route : défauts, puis `screenshot`, puis les entrées de `screenshotRoutes`. */
export function screenshotFor(
  route: string,
  config: {
    screenshot: ScreenshotSettings;
    screenshotRoutes: Record<string, ScreenshotSettings>;
  },
): ResolvedScreenshot {
  const layers = [
    config.screenshot,
    ...Object.entries(config.screenshotRoutes)
      .filter(([pattern]) => matchesRoutePattern(pattern, route))
      .map(([, settings]) => settings),
  ];
  const result = { ...DEFAULT_SCREENSHOT };
  for (const layer of layers) {
    // Un champ `undefined` ne remplace pas la valeur d'avant.
    const set = Object.fromEntries(Object.entries(layer).filter(([, v]) => v !== undefined));
    Object.assign(result, set, { hide: [...result.hide, ...(layer.hide ?? [])] });
  }
  return result;
}
