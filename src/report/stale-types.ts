/**
 * Contrat des images obsolètes, lu par la visionneuse.
 * Ajouter un champ est permis ; en retirer ou en renommer un change `version`.
 *
 * GET  /api/stale?report=<id>  → StaleReport (sans `report` : le rapport courant)
 * POST /api/refresh            RefreshRequest → RunStatus (`ui` seulement, 409 si une capture tourne)
 */
import type { VariantKey } from "./states-types.js";

export type SourceChange = {
  /** Chemin relatif au projet. */
  file: string;
  change: "changed" | "deleted" | "added";
};

export type StalePage = {
  /** Nombre de fichiers changés depuis la capture. 0 : l'image est à jour. */
  total: number;
  /** Les premiers, du plus proche de la page au plus lointain. */
  changes: SourceChange[];
};

export type StaleReport = {
  version: 1;
  report: string | null;
  /** Change quand le rapport est réécrit (page rafraîchie) : la visionneuse le relit. */
  revision: number | null;
  /** Pages (`pageId`) avec une empreinte. Absente d'ici : état inconnu, jamais « obsolète ». */
  pages: Record<string, StalePage>;
  /** Fichiers qui touchent le plus de pages. */
  causes: Array<SourceChange & { pages: number }>;
  /** Mode `ui` seulement : la page peut relancer des captures. */
  launcher?: { running: boolean; refresh: RefreshStatus | null };
};

export type RefreshRequest = {
  /** Id du rapport à mettre à jour. */
  report: string;
  /** Pages (`pageId`) à refaire. Absent : toutes celles qui sont obsolètes. */
  pages?: string[];
  /** Seulement ces états, ajoutés à ceux des pages. Absent : les réglages du rapport. */
  variants?: VariantKey[];
};

/** Dernier rafraîchissement du serveur, en cours ou fini. */
export type RefreshStatus = {
  report: string;
  pages: string[];
  /** Pages dont la nouvelle image est déjà dans le rapport : elles n'attendent plus. */
  updated?: string[];
  done: number;
  state: "running" | "done" | "failed" | "stopped";
  /** Première erreur du log. */
  error?: string;
};
