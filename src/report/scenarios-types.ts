/**
 * Contrat public de `scenarios.json` (`--scenarios`) : lu par la galerie et le canevas.
 * Même forme que RenderFlow (statuts en anglais). Ajouter un champ est permis ;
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
  steps: ScenarioStepRecord[];
  /** Écritures bloquées par la garde (sans doublon) : `mutation DeleteSite`, `POST /api/sites`. */
  blocked: string[];
  /** Scénario invalide ou page non rechargée : aucune étape jouée. */
  error?: string;
  ms?: number;
};

export type ScenariosReport = {
  version: 1;
  scenarios: ScenarioRecord[];
};
