import { mkdirSync } from "node:fs";
import path from "node:path";

import { toSlug } from "./slug.js";

/** Date dans le nom du dossier d'un rapport : `2026-12-05_2130`. */
export function stamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}

/**
 * Crée le dossier d'un rapport : `2026-12-05_2130`, ou `2026-12-05_2130_refonte` avec un nom.
 * Déjà pris (deux captures dans la même minute) : `-2`, `-3`… `mkdir` sans `recursive` échoue si
 * le dossier existe : deux captures lancées ensemble n'ont jamais le même.
 */
export function createReportDir(outDir: string, date: Date, name?: string): string {
  mkdirSync(outDir, { recursive: true });
  const base = path.join(outDir, name ? `${stamp(date)}_${toSlug(name)}` : stamp(date));
  for (let n = 1; ; n++) {
    const dir = n === 1 ? base : `${base}-${n}`;
    try {
      mkdirSync(dir);
      return dir;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}
