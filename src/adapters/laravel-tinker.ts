import { spawn } from "node:child_process";

import type { Persona, Session, SessionAdapter } from "../config/types.js";

const TIMEOUT_MS = 60_000;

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

/**
 * Lance une commande et rend sa sortie. Groupe de processus à part (`detached`) : un second
 * Ctrl+C, ou le terminal fermé, touche tout le groupe et couperait la révocation en cours.
 */
function run(command: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      timeout: TIMEOUT_MS,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0) return resolve(stdout);
      const why = signal ? `stopped by ${signal}` : `exit code ${code}`;
      reject(new Error(`tinker: ${command} failed (${why}) ${stderr.trim().slice(0, 500)}`.trim()));
    });
  });
}

/** Lance du PHP par `php artisan tinker` et lit le JSON entre les marqueurs. */
export async function runTinker(code: string, options: Pick<TinkerOptions, "backDir" | "marker" | "php">) {
  const marker = options.marker ?? "@@ATLAS@@";
  const args = ["artisan", "tinker", `--execute=${code}`];
  const stdout = await run(options.php ?? "php", args, options.backDir);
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
