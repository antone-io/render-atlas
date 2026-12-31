/**
 * Contrat de l'historique des rapports (versions), lu par la visionneuse.
 * Ajouter un champ est permis ; en retirer ou en renommer un change `version`.
 *
 * GET /api/reports          → ReportHistory (le plus récent d'abord)
 * GET /reports/<id>/<file>  → fichier de ce rapport (JSON ou PNG), comme `/atlas/<file>`
 *
 * La visionneuse choisit une version par l'URL : `/canvas/?report=<id>`.
 * Sans `report` : `/atlas/`, le rapport courant du serveur.
 */
export type ReportInfo = {
  /** Nom du dossier dans `outDir` : `2026-12-05_2130` ou `2026-12-05_2130_refonte-mobile`. */
  id: string;
  /** Nom donné par `--name`, tel qu'écrit. Absent sans nom. */
  name?: string;
  startedAt: string;
  /** Nombre de pages capturées avec une image. */
  captures: number;
  /**
   * Nombre d'images du rapport, comme dans le canevas : pages, scénarios et états, chaque fichier
   * une fois. Absent : serveur d'avant ce champ.
   */
  images?: number;
  viewports: string[];
  locales: string[];
  states: boolean;
  scenarios: boolean;
  /** Capture arrêtée avant la fin : les images déjà prises sont là. */
  interrupted?: boolean;
  /** Capture en cours sur ce serveur. */
  live?: boolean;
};

export type ReportHistory = {
  version: 1;
  /** Rapport servi sous `/atlas/`, null si aucun (ou s'il est hors de `outDir`). */
  current: string | null;
  reports: ReportInfo[];
};
