import { createContext, useContext } from "react";
import type { Removal } from "@core/report/shown";
import type { VariantKey } from "@core/report/states-types";
import type { StaleReport } from "@core/report/stale-types";
import type { UndoAction } from "@core/report/undo";

/** Images obsolètes du rapport affiché, et leur rafraîchissement. */
export type Stale = {
  /** Null sans serveur (file://), ou avec un serveur d'avant cette fonction. */
  report: StaleReport | null;
  /** Pages (`pageId`) dont le code a changé. */
  ids: ReadonlySet<string>;
  /** Pages en cours de capture. */
  refreshing: ReadonlySet<string>;
  /** Le serveur peut capturer (`render-atlas ui`). */
  canRefresh: boolean;
  /** Une capture tourne déjà : le serveur en fait une à la fois. */
  busy: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
  /** Refait ces pages, ou toutes celles qui sont obsolètes. `variants` : y ajoute ces états. */
  refresh: (ids?: string[], variants?: VariantKey[]) => void;
  stop: () => void;
  /** Retire des variantes ou des scénarios du rapport. Leurs images restent sur le disque. */
  remove: (removal: Removal) => void;
  /** Annule ou refait la dernière action du rapport. Rend son nom ; null : aucune, ou échec. */
  moveHistory: (action: UndoAction) => Promise<string | null>;
  clearError: () => void;
};

const NONE: ReadonlySet<string> = new Set();

/** Hors d'un StaleProvider, ou sans serveur : aucun badge, aucune action. */
export const NO_STALE: Stale = {
  report: null,
  ids: NONE,
  refreshing: NONE,
  canRefresh: false,
  busy: false,
  progress: null,
  error: null,
  refresh: () => undefined,
  stop: () => undefined,
  remove: () => undefined,
  moveHistory: () => Promise.resolve(null),
  clearError: () => undefined,
};

export const StaleContext = createContext<Stale>(NO_STALE);

export const useStale = () => useContext(StaleContext);
