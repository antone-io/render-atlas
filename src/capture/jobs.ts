import type { ResolvedConfig } from "../config/load-config.js";
import type { AtlasRoute, Persona, SampleData, Session } from "../config/types.js";
import type { CaptureOptions } from "./options.js";

export type Job = {
  /** Route canonique. */
  route: string;
  /** Nom de fichier de la capture, sans extension : `projects/_slug_`. */
  routeKey: string;
  locale: string;
  viewport: string;
  guest: boolean;
  url: string;
  /** Persona de la session (`personas`) ; absente sans personas. */
  persona?: string;
};

/** Dossier de la persona devant les fichiers d'une capture : `[]` sans persona. */
export const personaDir = (job: Pick<Job, "persona">): string[] => (job.persona ? [job.persona] : []);

export type SkippedRoute = { route: string; reason: string };

type Variant = { values: Record<string, string>; label: string[] };
type Resolver = (segment: string) => Promise<string[] | { skip: string }>;

export const isDynamic = (segment: string) => segment.startsWith("[") && segment.endsWith("]");

/**
 * Remplace les segments dynamiques par leurs valeurs. Une seule valeur : le nom du fichier
 * garde le nom du segment (`_slug_`). Plusieurs valeurs (onglets) : chaque valeur a son fichier.
 */
export async function expandRoute(
  route: string,
  resolve: Resolver,
): Promise<Variant[] | { skip: string }> {
  let variants: Variant[] = [{ values: {}, label: [] }];
  for (const segment of route.split("/").filter(Boolean)) {
    if (!isDynamic(segment)) {
      variants = variants.map((v) => ({ ...v, label: [...v.label, segment] }));
      continue;
    }
    const values = await resolve(segment);
    if (!Array.isArray(values)) return values;
    if (!values.length) return { skip: `no value for ${segment}` };
    const many = values.length > 1;
    variants = variants.flatMap((v) =>
      values.map((value) => ({
        values: { ...v.values, [segment]: value },
        label: [...v.label, many ? value : `_${segment.replace(/\W/g, "")}_`].filter(Boolean),
      })),
    );
  }
  return variants;
}

/**
 * Remplit un chemin avec les valeurs de ses segments. Une valeur vide retire le segment.
 * Le slash final du modèle est gardé (`trailingSlash` de Next.js).
 */
export function fillPath(template: string, values: Record<string, string>): string {
  const filled = template
    .split("/")
    .map((s) => (s in values ? values[s]! : s))
    .filter((s, i) => i === 0 || s !== "")
    .join("/");
  if (filled === "") return "/";
  return template.length > 1 && template.endsWith("/") ? `${filled}/` : filled;
}

/** URL d'un chemin dans une langue, selon le préfixe (règles de next-intl). */
export function localeUrl(
  baseUrl: string,
  locale: string,
  urlPath: string,
  { locales, localePrefix }: Pick<ResolvedConfig, "locales" | "localePrefix">,
): string {
  const prefixed =
    localePrefix === "always" || (localePrefix === "as-needed" && locale !== locales[0]);
  if (!prefixed || locale === "default") return `${baseUrl}${urlPath}`;
  return `${baseUrl}/${locale}${urlPath === "/" ? "" : urlPath}`;
}

/** Slash final retiré (`trailingSlash` de Next.js) : `/a/` et `/a` sont le même chemin. */
const trimSlash = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);

/** Filtre `--only` : une URL collée depuis le navigateur garde seulement son chemin. */
function normalizeFilter(filter: string): string {
  const exact = filter.endsWith("$");
  let value = exact ? filter.slice(0, -1) : filter;
  if (/^https?:\/\//.test(value)) {
    try {
      value = new URL(value).pathname;
    } catch {
      // URL invalide : filtre gardé tel quel.
    }
  }
  value = trimSlash(value);
  return exact ? `${value}$` : value;
}

/**
 * `--only /route$` : route exacte ; sinon texte contenu dans la route. Virgule : plusieurs filtres.
 * Une URL complète est réduite à son chemin.
 */
export function matchesOnly(route: string, only: string): boolean {
  const filters = only
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean)
    .map(normalizeFilter);
  if (!filters.length) return true;
  const path = trimSlash(route);
  return filters.some((f) => (f.endsWith("$") ? path === f.slice(0, -1) : path.includes(f)));
}

/**
 * Valeurs des segments d'un modèle de chemin lues dans un chemin réel, ou null s'il ne
 * correspond pas : `/annotations/[slug]/parametres` + `/annotations/acme/parametres` →
 * `{ "[slug]": "acme" }`. `prefix` : le modèle peut continuer après le chemin (sous-pages,
 * `/annotations/[slug]/parametres/general`). Segments attrape-tout (`[...x]`) non gérés.
 */
export function matchTemplate(
  template: string,
  realPath: string,
  { prefix = false }: { prefix?: boolean } = {},
): Record<string, string> | null {
  const parts = (p: string) => p.split("/").filter(Boolean);
  const want = parts(template);
  const got = parts(realPath);
  if (prefix ? want.length < got.length : want.length !== got.length) return null;
  const values: Record<string, string> = {};
  for (const [i, segment] of want.slice(0, got.length).entries()) {
    const value = got[i]!;
    if (!isDynamic(segment)) {
      if (segment !== value) return null;
      continue;
    }
    if (segment.startsWith("[...") || segment.startsWith("[[")) return null;
    try {
      values[segment] = decodeURIComponent(value);
    } catch {
      return null;
    }
  }
  return values;
}

/**
 * Chemins de pages réelles dans `--only` (URL collée ou chemin sans crochets). Sans `$` final :
 * la page et ses sous-pages, comme un filtre texte ; avec `$` : la page seule.
 */
function pagePaths(only: string): Array<{ path: string; exact: boolean }> {
  return only
    .split(",")
    .map((f) => normalizeFilter(f.trim()))
    .map((f) => ({ path: f.replace(/\$$/, ""), exact: f.endsWith("$") }))
    .filter(({ path }) => path.startsWith("/") && !path.includes("["));
}

export async function buildJobs(input: {
  config: ResolvedConfig;
  options: CaptureOptions;
  routes: AtlasRoute[];
  data: SampleData;
  session: Session | null;
  persona?: Persona;
}): Promise<{ jobs: Job[]; skipped: SkippedRoute[] }> {
  const { config, options, routes, data, session, persona } = input;
  const owner = persona ? { persona: persona.id } : {};
  const jobs: Job[] = [];
  const skipped: SkippedRoute[] = [];
  const pages = pagePaths(options.only);
  for (const { path: route, localized } of routes) {
    // Route canonique qui ne correspond pas : ses pages réelles peuvent correspondre
    // (URL d'une page `/projects/acme` pour la route `/projects/[slug]`).
    const routeMatches = matchesOnly(route, options.only);
    const skipReason = config.skipRoutes[route];
    if (skipReason && !routeMatches) continue;
    if (skipReason) {
      skipped.push({ route, reason: skipReason });
      continue;
    }
    const resolve: Resolver = async (segment) =>
      (await config.segments?.(segment, { route, data, session, ...(persona ? { persona } : {}) })) ?? {
        skip: `no value for ${segment} (config.segments)`,
      };
    // Page précise demandée (URL collée), ou une de ses sous-pages : les valeurs viennent de
    // l'URL, pas de `segments` (qui choisit souvent le premier élément local). Les segments
    // après l'URL (sous-page dynamique) passent par `segments`.
    const direct: Array<{ locale: string; page: string; values: Record<string, string> }> = [];
    for (const locale of options.locales) {
      const template = localeUrl(config.baseUrl, locale, localized?.[locale] ?? route, config);
      const templatePath = template.slice(config.baseUrl.length) || "/";
      for (const page of pages) {
        const values = matchTemplate(templatePath, page.path, { prefix: !page.exact });
        if (values) direct.push({ locale, page: JSON.stringify(values), values });
      }
    }
    if (direct.length) {
      for (const { locale, page, values } of direct) {
        const variants = await expandRoute(route, async (segment) =>
          segment in values ? [values[segment]!] : resolve(segment),
        );
        if (!Array.isArray(variants)) {
          skipped.push({ route, reason: variants.skip });
          continue;
        }
        // Plusieurs pages de la même route (`--only /a/x,/a/y`) : `_slug_` donnerait le même fichier.
        const several = direct.some((d) => d.locale === locale && d.page !== page);
        for (const variant of variants) {
          const label = several ? fillPath(route, variant.values).split("/") : variant.label;
          const routeKey = label.filter(Boolean).join("/") || "index";
          const urlPath = fillPath(localized?.[locale] ?? route, variant.values);
          const url = localeUrl(config.baseUrl, locale, urlPath, config);
          for (const viewport of options.viewports) {
            jobs.push({
              route,
              routeKey,
              locale,
              viewport,
              guest: config.guestRoutes.includes(route),
              url,
              ...owner,
            });
          }
        }
      }
      continue;
    }
    const variants = await expandRoute(route, resolve);
    if (!Array.isArray(variants)) {
      if (routeMatches) skipped.push({ route, reason: variants.skip });
      continue;
    }
    for (const variant of variants) {
      const routeKey = variant.label.join("/") || "index";
      for (const locale of options.locales) {
        const urlPath = fillPath(localized?.[locale] ?? route, variant.values);
        const url = localeUrl(config.baseUrl, locale, urlPath, config);
        const pageMatches =
          routeMatches ||
          matchesOnly(urlPath, options.only) ||
          matchesOnly(new URL(url).pathname, options.only);
        if (!pageMatches) continue;
        for (const viewport of options.viewports) {
          jobs.push({
            route,
            routeKey,
            locale,
            viewport,
            guest: config.guestRoutes.includes(route),
            url,
            ...owner,
          });
        }
      }
    }
  }
  // Deux routes sur la même URL (alias) : une seule capture.
  const seen = new Set<string>();
  const unique = jobs.filter((job) => {
    const key = `${job.url}|${job.viewport}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { jobs: unique, skipped };
}
