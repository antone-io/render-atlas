import type { RefreshStatus } from "../report/stale-types.js";

/**
 * Contrat de l'API du lanceur (`render-atlas ui`) : lu par la page `/` de la galerie.
 * Ajouter un champ est permis ; en retirer ou en renommer un change `version`.
 *
 * GET  /api/launcher      → LauncherInfo
 * POST /api/run           RunRequest → RunStatus (409 si une capture tourne déjà)
 * GET  /api/run?since=N   → RunStatus, lignes de log à partir de la ligne N
 * POST /api/stop          → RunStatus
 * POST /api/refresh       → voir `src/report/stale-types.ts`
 */

/** Options d'une capture, choisies dans la page. Vérifiées par le serveur comme les flags de la CLI. */
export type RunRequest = {
  only?: string;
  locales?: string[];
  viewports?: string[];
  workers?: number;
  scale?: 1 | 2 | 3;
  states?: boolean;
  statesMax?: number;
  statesTime?: number;
  scenarios?: boolean;
  /** Ids des personas (`--persona`). */
  personas?: string[];
  /** Nom de la version (`--name`), ajouté au dossier du rapport. */
  name?: string;
};

export type RunState = "running" | "done" | "failed" | "stopped";

export type RunStatus = {
  id: number;
  state: RunState;
  startedAt: string;
  endedAt?: string;
  /** Commande équivalente, à copier : `render-atlas capture --states --locale all`. */
  command: string;
  exitCode?: number | null;
  /** Lignes de log à partir de `logStart`. */
  log: string[];
  /** Numéro de la première ligne de `log` (paramètre `since`). */
  logStart: number;
  /** Nombre total de lignes de log du run. */
  logTotal: number;
  /** Dossier du rapport, relatif au projet, dès qu'il est connu. */
  reportDir?: string;
  /** Pages refaites dans un rapport existant ; absent pour une capture. */
  refresh?: RefreshStatus;
};

export type LauncherInfo = {
  version: 1;
  /** Fichier de config, relatif au projet. */
  configFile: string;
  locales: string[];
  viewports: string[];
  /** La config a des scénarios (`--scenarios` utile). */
  scenarios: boolean;
  /** Personas de la config (id et nom), vide sans `personas`. */
  personas?: Array<{ id: string; label: string }>;
  /** Options sans flag : `defaults` de la config, sinon les défauts de la CLI. */
  defaults: {
    workers: number;
    scale: number;
    statesMax: number;
    statesTime: number;
    locales?: string[];
    viewports?: string[];
    personas?: string[];
  };
  /** Dernier run du serveur (en cours ou fini), null si aucun. */
  run: RunStatus | null;
  /** Dernier rapport servi sous `/atlas/`, relatif au projet. */
  latestReport: string | null;
};
