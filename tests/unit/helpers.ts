import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { resolveConfig, type ResolvedConfig } from "../../src/config/load-config.js";
import type { AtlasConfig } from "../../src/config/types.js";

/** Config résolue comme en vrai, avec des valeurs minimales que chaque test complète. */
export function makeConfig(overrides: Partial<AtlasConfig> = {}): ResolvedConfig {
  return resolveConfig({ baseUrl: "http://app.localhost", routes: [], ...overrides }, "/project/render-atlas.config.mjs");
}

/** Dossier temporaire propre à un test, supprimé par la fonction rendue. */
export function makeTempDir(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "render-atlas-test-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Écrit un fichier et crée ses dossiers parents. */
export function writeFile(root: string, relative: string, content: string | Buffer = ""): string {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
}
