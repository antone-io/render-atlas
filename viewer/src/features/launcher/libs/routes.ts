/**
 * URLs du lanceur (`render-atlas ui`). Le serveur sert la page du lanceur sur `/` :
 * la page Pages de la galerie part donc ailleurs. Une seule constante à changer si l'URL bouge.
 */
export const LAUNCHER_RUN_HREF = "/";
export const LAUNCHER_PAGES_HREF = "/pages/";

/** API du serveur `render-atlas ui` (contrat : src/server/launcher-types.ts). */
export const LAUNCHER_API = {
  info: "/api/launcher",
  run: "/api/run",
  stop: "/api/stop",
} as const;
