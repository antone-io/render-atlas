import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

/** Au-delà (vidéo, archive), la taille sert d'empreinte : pas de lecture. */
const MAX_READ = 10 * 1024 * 1024;

/** Fichier d'environnement : jamais lu, il contient des secrets. Le nom réel compte aussi (lien). */
export function isEnvFile(file: string): boolean {
  const named = (f: string) => path.basename(f).toLowerCase().startsWith(".env");
  if (named(file)) return true;
  try {
    return named(realpathSync(file));
  } catch {
    return false;
  }
}

export const hashOf = (content: Buffer | string): string =>
  createHash("sha1").update(content).digest("hex").slice(0, 16);

type Known = { stamp: string; hash: string };

/**
 * Empreintes du contenu, gardées tant que la date et la taille du fichier ne changent pas : une
 * comparaison ne relit que les fichiers touchés. `onRead` reçoit le contenu lu (imports).
 */
export class FileHashes {
  private known = new Map<string, Known>();

  constructor(private onRead?: (file: string, content: Buffer) => void) {}

  /** Empreinte actuelle, null si le fichier est absent, illisible ou interdit. */
  get(file: string): string | null {
    let stamp: string;
    let size: number;
    try {
      const stat = statSync(file);
      if (!stat.isFile()) return null;
      size = stat.size;
      // `ctime` : un outil qui remet l'ancienne date (`touch -r`, archive) ne trompe pas le cache.
      stamp = `${stat.mtimeMs}|${stat.ctimeMs}|${size}`;
    } catch {
      this.known.delete(file);
      return null;
    }
    const before = this.known.get(file);
    if (before?.stamp === stamp) return before.hash;
    if (isEnvFile(file)) return null;
    try {
      let hash = `size:${size}`;
      if (size <= MAX_READ) {
        const content = readFileSync(file);
        hash = hashOf(content);
        this.onRead?.(file, content);
      }
      this.known.set(file, { stamp, hash });
      return hash;
    } catch {
      return null;
    }
  }
}
