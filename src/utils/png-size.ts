import { closeSync, openSync, readSync } from "node:fs";

/** Taille d'un PNG lue dans son en-tête (IHDR), sans décoder l'image. Null si illisible. */
export function readPngSize(file: string): { width: number; height: number } | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const header = Buffer.alloc(24);
    if (readSync(fd, header, 0, 24, 0) < 24) return null;
    if (header.readUInt32BE(0) !== 0x89504e47 || header.toString("ascii", 12, 16) !== "IHDR") return null;
    return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
  } catch {
    // Fichier absent ou illisible : pas de taille, la visionneuse s'en passe.
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
