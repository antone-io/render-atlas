/**
 * Contrat public de `summary.json` : lu par la visionneuse et par les outils de l'hôte.
 * Ajouter un champ est permis ; en retirer ou en renommer un change `version`.
 */
/** Bilan des états d'une page (`--states`), détail dans `states.json`. */
export type StatesNote =
  { captured: number; duplicates: number; truncated: boolean; ms: number } | { error: string };

/** Bilan des scénarios d'une page (`--scenarios`), détail dans `scenarios.json`. */
export type ScenariosNote =
  | { scenarios: number; ok: number; captures: number; blocked: number; ms: number }
  | { error: string };

export type PageResult = {
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url: string;
  /** Persona de la session (`personas`) ; absente sans personas. Fichiers sous `<persona>/`. */
  persona?: string;
  /** Chemin du PNG, relatif au dossier du rapport. Null si la capture a échoué. */
  file: string | null;
  /** Date de l'image : une page reprise pendant la même capture réécrit le même fichier. */
  capturedAt?: string;
  /** Taille CSS de la capture (pixels du PNG / densité). */
  width?: number | null;
  height?: number | null;
  status?: number;
  finalUrl?: string;
  warnings?: string[];
  /** Réponses simulées (config `mocks`) reçues par la page avant sa capture ; absent sans elles. */
  mocks?: string[];
  /** À la capture : un chargement encore visible, ou une zone principale encore vide. */
  loading?: boolean;
  /**
   * La page a une case, une radio ou un interrupteur à cocher, même caché derrière un mode : la
   * variante `checked` y a un sens. Absent : pas su (page pas prête, ou capturée avant ce champ).
   */
  toggles?: boolean;
  ok: boolean;
  error?: string;
  ms: number;
  states?: StatesNote | null;
  scenarios?: ScenariosNote | null;
  /** Page refaite dans ce rapport (`render-atlas refresh`) : date de sa dernière capture. */
  refreshedAt?: string;
};

export type SkippedRoute = { route: string; reason: string };

export type Summary = {
  version: 1;
  /** Nom de la version (`--name`), absent sans nom. */
  name?: string;
  /** Capture arrêtée avant la fin (Ctrl+C, terminal fermé, erreur) : résultats partiels. */
  interrupted?: boolean;
  startedAt: string;
  baseUrl: string;
  options: {
    locales: string[];
    viewports: string[];
    only: string;
    workers: number;
    states: boolean;
    scenarios: boolean;
    scale: number;
    /** Limites de `--states`, pour refaire une page avec les mêmes ; absent sans états. */
    statesMax?: number;
    statesTime?: number;
    /** Personas capturées (`--persona`), absent sans personas. */
    personas?: string[];
  };
  /** Id et nom des personas capturées, dans l'ordre (filtre « Account » de la galerie). */
  personas?: Array<{ id: string; label: string }>;
  durationMs: number;
  counts: { ok: number; failed: number; loading: number; skipped: number };
  results: PageResult[];
  skipped: SkippedRoute[];
  /** Routes (`routeKey`) dans l'ordre de capture : ordre des sections du canevas. */
  order?: string[];
};
