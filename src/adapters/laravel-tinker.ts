import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { Persona, Session, SessionAdapter } from "../config/types.js";

const execFileAsync = promisify(execFile);

export type TinkerOptions = {
  /** Dossier du back Laravel. */
  backDir: string;
  /**
   * Code PHP qui crée la session et l'écrit en JSON entre deux marqueurs. Fonction : reçoit la
   * persona en cours (`personas`), ou rien sans personas. L'hôte échappe ce qu'il y met.
   */
  createPhp: string | ((persona?: Persona) => string);
  /** Code PHP qui révoque la session. Il écrit `{"ok":true}` entre deux marqueurs. */
  revokePhp?: (session: Session) => string;
  /** Marqueur autour du JSON. Défaut : `@@ATLAS@@`. */
  marker?: string;
  /** Binaire PHP. Défaut : `php`. */
  php?: string;
};

/** Lance du PHP par `php artisan tinker` et lit le JSON entre les marqueurs. */
export async function runTinker(code: string, options: Pick<TinkerOptions, "backDir" | "marker" | "php">) {
  const marker = options.marker ?? "@@ATLAS@@";
  const { stdout } = await execFileAsync(options.php ?? "php", ["artisan", "tinker", `--execute=${code}`], {
    cwd: options.backDir,
    timeout: 60_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}(.*)${escaped}`, "s").exec(stdout);
  // Jamais afficher stdout : il peut contenir un jeton.
  if (!match) throw new Error("tinker: unreadable answer (is the back running? is the database up?)");
  return JSON.parse(match[1]!) as Record<string, unknown>;
}

/**
 * Adaptateur `session` pour un back Laravel local. Le PHP vient de l'hôte :
 * render-atlas ne connaît ni ses modèles ni son système de jetons.
 */
export function laravelTinker(options: TinkerOptions): SessionAdapter {
  return {
    async create(persona) {
      const code =
        typeof options.createPhp === "function" ? options.createPhp(persona) : options.createPhp;
      const result = await runTinker(code, options);
      if (result.error) throw new Error(`tinker: ${String(result.error)}`);
      return result;
    },
    async revoke(session) {
      if (!options.revokePhp) return false;
      try {
        return (await runTinker(options.revokePhp(session), options)).ok === true;
      } catch {
        // Révocation échouée : le jeton expire seul (durée choisie par l'hôte).
        return false;
      }
    },
  };
}
