import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import type { AtlasRoute, RoutesContext } from "../config/types.js";

const PAGE_FILE = /^page\.(tsx|ts|jsx|js|mdx)$/;

/**
 * Routes d'un dossier `app/` de Next.js : un `page.*` = une route.
 * Ignorés : groupes `(x)` (retirés de l'URL), dossiers privés `_x`, slots `@x`,
 * routes interceptées `(.)x`, `api/`.
 */
export function scanAppRoutes(appDir: string): string[] {
  if (!existsSync(appDir)) throw new Error(`App directory not found: ${appDir}`);
  const routes: string[] = [];
  const walk = (dir: string, segments: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (!entry.isDirectory()) {
        if (PAGE_FILE.test(name)) routes.push(`/${segments.join("/")}`);
        continue;
      }
      if (name === "api" || name.startsWith("_") || name.startsWith("@") || name.startsWith("(.")) continue;
      const isGroup = /^\(.*\)$/.test(name);
      walk(path.join(dir, name), isGroup ? segments : [...segments, name]);
    }
  };
  walk(appDir, []);
  return [...new Set(routes)].sort();
}

/**
 * Adaptateur `routes` : toutes les pages d'un dossier `app/`.
 * App avec `[locale]` : passer le dossier `app/[locale]`.
 */
export function nextAppRoutes(appDir = "src/app") {
  return ({ root }: RoutesContext): AtlasRoute[] =>
    scanAppRoutes(path.resolve(root, appDir)).map((route) => ({ path: route }));
}
