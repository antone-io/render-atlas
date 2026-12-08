import { readFileSync } from "node:fs";
import path from "node:path";

import type { AtlasRoute, RoutesContext } from "../config/types.js";
import { scanAppRoutes } from "./next-app.js";

/**
 * Lit le bloc `pathnames` d'un fichier de routing next-intl, en texte (sans l'exécuter) :
 * `"/about": "/about"` ou `"/about": { fr: "/a-propos", en: "/about" }`.
 */
export function parsePathnames(source: string): Record<string, Record<string, string> | string> {
  const start = source.indexOf("pathnames");
  if (start < 0) return {};
  const block = source.slice(start);
  const entries: Record<string, Record<string, string> | string> = {};
  const re = /["'](\/[^"']*)["']\s*:\s*(?:["']([^"']+)["']|\{([^}]*)\})/g;
  for (const m of block.matchAll(re)) {
    const [, canonical, single, object] = m;
    if (single) {
      entries[canonical!] = single;
      continue;
    }
    const localized: Record<string, string> = {};
    for (const l of object!.matchAll(/["']?([\w-]+)["']?\s*:\s*["']([^"']+)["']/g)) localized[l[1]!] = l[2]!;
    if (Object.keys(localized).length) entries[canonical!] = localized;
  }
  return entries;
}

/**
 * Adaptateur `routes` pour next-intl : `pathnames` du fichier de routing, plus (option
 * `appDir`) les pages du dossier `app/[locale]` absentes du routing, même URL partout.
 */
export function nextIntlRoutes(routingFile = "src/i18n/routing.ts", options: { appDir?: string } = {}) {
  return ({ root }: RoutesContext): AtlasRoute[] => {
    const pathnames = parsePathnames(readFileSync(path.resolve(root, routingFile), "utf8"));
    const routes: AtlasRoute[] = Object.entries(pathnames).map(([route, value]) => ({
      path: route,
      localized: typeof value === "string" ? undefined : value,
    }));
    if (options.appDir) {
      const known = new Set(Object.keys(pathnames));
      for (const route of scanAppRoutes(path.resolve(root, options.appDir))) {
        if (!known.has(route)) routes.push({ path: route });
      }
    }
    return routes;
  };
}
