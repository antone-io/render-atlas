import path from "node:path";
import { fileURLToPath } from "node:url";
import { withRenderPicker } from "@antone-io/render-picker/next";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// Racine du dépôt : la visionneuse importe ../src/report (contrat summary.json),
// Turbopack doit donc voir au-delà du dossier viewer.
const repoRoot = fileURLToPath(new URL("..", import.meta.url));

export default function config(phase: string): NextConfig {
  const base: NextConfig = {
    turbopack: { root: path.resolve(repoRoot) },
    images: { unoptimized: true },
    trailingSlash: true,
  };
  // Chemins relatifs (`./_next/…`) : les pages du rapport s'ouvrent en file://, sans serveur.
  if (phase !== PHASE_DEVELOPMENT_SERVER) return { ...base, output: "export", assetPrefix: "." };
  // En dev, le rapport vient du serveur `render-atlas view` : l'export statique interdit les rewrites.
  const target = process.env.ATLAS_DEV_SERVER ?? "http://127.0.0.1:4600";
  // Render Picker : en dev seulement, donc jamais dans l'export publié avec le paquet.
  return withRenderPicker({
    ...base,
    // Dossier de build propre à chaque serveur de dev : plusieurs `next dev` en même temps.
    distDir: process.env.ATLAS_DIST_DIR ?? ".next",
    // Galerie ouverte sur 127.0.0.1 (adresse du serveur `view`) : ressources de dev permises.
    allowedDevOrigins: ["127.0.0.1"],
    async rewrites() {
      const server = target.replace(/\/$/, "");
      // `/reports/` : versions (`?report=<id>`). `/api/` : leur liste, et le lanceur de `ui`.
      return [
        { source: "/atlas/:path*", destination: `${server}/atlas/:path*` },
        { source: "/reports/:path*", destination: `${server}/reports/:path*` },
        { source: "/api/:path*", destination: `${server}/api/:path*` },
      ];
    },
  });
}
