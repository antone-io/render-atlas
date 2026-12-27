/**
 * Contrat des images obsolètes, lu par la visionneuse.
 * Ajouter un champ est permis ; en retirer ou en renommer un change `version`.
 *
 * GET  /api/stale?report=<id>  → StaleReport (sans `report` : le rapport courant)
 * POST /api/refresh            RefreshRequest → RunStatus (`ui` seulement, 409 si une capture tourne)
 * POST /api/remove             RemoveRequest → UndoResult (mêmes règles que /api/undo)
 * POST /api/undo               UndoRequest → UndoResult (`ui` seulement, 409 si ce rapport est en cours)
 */
import type { Removal, Shown } from "./shown.js";
import type { VariantKey } from "./states-types.js";
import type { UndoAction, UndoState } from "./undo.js";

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
  /** Prochaine action à annuler et à refaire dans ce rapport. */
  history?: UndoState;
  /** Variantes et scénarios que le rapport montre : cochés dans le menu d'une capture. */
  shown?: Shown;
};

/** Retire des images du rapport. Elles restent sur le disque : l'action s'annule. */
export type RemoveRequest = Removal & {
  /** Id du rapport. */
  report: string;
};

export type UndoRequest = {
  /** Id du rapport. */
  report: string;
  action: UndoAction;
};

/** Action faite, annulée ou refaite ; null : il n'y en avait pas. */
export type UndoResult = { label: string | null };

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
  /**
   * Dossier des nouvelles images, relatif au rapport. Une image de là est déjà refaite, même si sa
   * page est encore en cours.
   */
  dir?: string;
  done: number;
  state: "running" | "done" | "failed" | "stopped";
  /** Première erreur du log. */
  error?: string;
};
