import type { Page } from "playwright";

import type { Mocks } from "../mocks/types.js";

/**
 * Texte d'une cible : chaîne exacte, RegExp, ou clé de traduction `{ t: "common.select" }`
 * lue dans les messages de la langue (config `messages`).
 */
export type ScenarioText = string | RegExp | { t: string };

export type AriaRole = Parameters<Page["getByRole"]>[0];

/**
 * Élément visé par une étape : un seul moyen parmi `role` (+ `name`), `testId`, `label`,
 * `text`, `css`. `within` limite la recherche à une cible parente, `nth` choisit parmi les
 * éléments visibles (défaut 0), `optional` laisse une capture se faire sans cet élément.
 */
export type ScenarioTarget = {
  role?: AriaRole;
  name?: ScenarioText;
  testId?: string;
  label?: ScenarioText;
  text?: ScenarioText;
  css?: string;
  within?: ScenarioTarget;
  nth?: number;
  optional?: boolean;
};

/** Un envoi de formulaire n'est permis que s'il s'arrête à la validation côté client. */
type Submit = { submit?: "validation" };

export type ScenarioStep =
  | ({ action: "click" | "rightclick"; target: ScenarioTarget } & Submit)
  | { action: "hover"; target: ScenarioTarget }
  | { action: "fill"; target: ScenarioTarget; value: string }
  | ({ action: "press"; key: string; target?: ScenarioTarget } & Submit)
  | { action: "expect"; target: ScenarioTarget }
  /** Texte visible dans la page, ou dans `target`. */
  | { action: "expectText"; text: ScenarioText; target?: ScenarioTarget }
  /**
   * Chemin attendu après une navigation. Chaîne : chemin canonique, préfixe de langue ajouté
   * comme pour les routes. RegExp : testée sur le chemin réel.
   */
  | { action: "expectUrl"; path: string | RegExp }
  /** Ouvre un chemin local (préfixe de langue ajouté). Demande `navigate: true`. */
  | { action: "goto"; path: string }
  | { action: "wait"; ms: number }
  | {
      action: "capture";
      /** Nom du fichier (kebab-case), unique dans le scénario. */
      name: string;
      /** Cible ou liste de cibles : découpe autour. Absente : l'écran. */
      target?: ScenarioTarget | ScenarioTarget[];
      /** Garde le pointeur en place (capture d'un survol). */
      keepPointer?: boolean;
      /** Sans cible : page entière au lieu de l'écran. */
      fullPage?: boolean;
      /** Hauteur fixe en px, centrée sur la cible : même cadre d'une capture à l'autre. */
      height?: number;
    };

export type ScenarioAction = ScenarioStep["action"];

/** Suite d'actions jouée sur une page rechargée. Aucune étape ne doit écrire en base. */
export type Scenario = {
  /** Identifiant en kebab-case : préfixe des fichiers. */
  name: string;
  title: string;
  /**
   * Parcours sur plusieurs pages : un clic peut changer de page, `goto` est permis.
   * Défaut : false (tout changement d'URL fait échouer le scénario). L'hôte reste local.
   */
  navigate?: boolean;
  /**
   * Réponses simulées, en place avant le rechargement qui ouvre le scénario, retirées à la fin.
   * Elles s'ajoutent à celles de la route (`mocks` de la config) et gagnent sur elles.
   */
  mocks?: Mocks;
  steps: ScenarioStep[];
};
