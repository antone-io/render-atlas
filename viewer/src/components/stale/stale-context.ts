import { createContext, useContext } from "react";
import type { VariantKey } from "@core/report/states-types";
import type { StaleReport } from "@core/report/stale-types";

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
  clearError: () => undefined,
};

export const StaleContext = createContext<Stale>(NO_STALE);

export const useStale = () => useContext(StaleContext);
