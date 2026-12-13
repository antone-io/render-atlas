// Types partagés des primitives, dans un .ts : un fichier pur (libs/) peut les importer
// sans tirer un .tsx, que le typecheck racine (tests, sans --jsx) refuse (TS6142).
import type { ReactNode } from "react";

/** Ton d'un Badge, StatusBadge, StatusDot ou d'une valeur de StatList. */
export type BadgeTone = "success" | "info" | "warning" | "neutral" | "danger";

/** Chiffre clé de StatList. */
export type StatItem = {
  label: string;
  value: ReactNode;
  /** Couleur de la valeur. Sans ton : texte principal. */
  tone?: BadgeTone;
  /** Valeur sans intérêt (ex. 0 échec) : texte faible, le ton est ignoré. */
  dim?: boolean;
};
