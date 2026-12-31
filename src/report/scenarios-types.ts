/**
 * Contrat public de `scenarios.json` (`--scenarios`) : lu par la galerie et le canevas.
 * Statuts en anglais. Ajouter un champ est permis ;
 * en retirer ou en renommer un change `version`.
 */
export type ScenarioStepStatus = "ok" | "failed" | "skipped";

export type ScenarioStepRecord = {
  action: string;
  /** Description lisible de l'étape : `click button "Select"`. */
  label: string;
  status: ScenarioStepStatus;
  /** Nom de la capture (étape `capture`). */
  name?: string;
  /** Chemin du PNG, relatif au dossier du rapport. */
  file?: string;
  /** Date de l'image : un scénario rejoué pendant la même capture réécrit le même fichier. */
  capturedAt?: string;
  /** Taille CSS de la capture (pixels du PNG / densité). */
  width?: number;
  height?: number;
  /** Cause de l'échec. */
  reason?: string;
  /** Chemin de la page après l'étape, quand il a changé (scénario `navigate`). */
  url?: string;
  /** Erreurs JS, console et requêtes en erreur apparues pendant l'étape. */
  errors?: string[];
};

export type ScenarioRecord = {
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url: string;
  /** Persona de la session (`personas`) ; absente sans personas. */
  persona?: string;
  name: string;
  title: string;
  status: "ok" | "failed";
  /** Capture en cours : `status` n'est pas encore le sien, et des images peuvent être d'avant. */
  running?: true;
  steps: ScenarioStepRecord[];
  /** Écritures bloquées par la garde (sans doublon) : `mutation DeleteSite`, `POST /api/sites`. */
  blocked: string[];
  /** Réponses simulées reçues pendant le scénario (route comprise) ; absent sans elles. */
  mocks?: string[];
  /** Réponse simulée jamais appelée ou en échec : la capture peut manquer sa donnée. */
  warnings?: string[];
  /**
   * Scénario invalide ou page non rechargée : aucune étape jouée. Aussi : capture arrêtée au milieu,
   * ou rafraîchissement en échec, dont les étapes et images sont celles d'avant.
   */
  error?: string;
  ms?: number;
};

export type ScenariosReport = {
  version: 1;
  scenarios: ScenarioRecord[];
};
