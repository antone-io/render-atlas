/**
 * Contrat public de `states.json` (`--states`) : lu par la vue States de la galerie et par le canevas.
 * Ajouter un champ est permis ; en retirer ou en renommer un casse les lecteurs.
 */

/**
 * États capturés, dans l'ordre d'affichage. `open-*` : premier item du menu ouvert. `popup` : fenêtre
 * ouverte par un bouton, un élément à part, sans repos (`shownBy` dit quel bouton).
 */
export const STATE_KEYS = [
  "rest",
  "hover",
  "focus",
  "active",
  "checked",
  "open",
  "open-hover",
  "open-focus",
  "open-active",
  "popup",
  "tooltip",
] as const;

export type StateKey = (typeof STATE_KEYS)[number];

/**
 * États demandés à part pour une page (`render-atlas refresh --variants`). `open` vaut pour tous les
 * `open-*`. `checked` (case, radio ou interrupteur, après un clic) n'existe qu'à la demande :
 * `--states` ne change aucun réglage. `popup` aussi : chaque bouton est cliqué, c'est long. Le repos est
 * toujours repris : les autres états se comparent à lui.
 */
export const VARIANT_KEYS = [
  "hover",
  "focus",
  "active",
  "checked",
  "open",
  "popup",
  "tooltip",
] as const satisfies readonly StateKey[];

export type VariantKey = (typeof VARIANT_KEYS)[number];

/** Un état : une capture, ou `same` (aucun changement visuel), ou une note (clic impossible…). */
export type StateShot = {
  /** Chemin du PNG, relatif au dossier du rapport. */
  file?: string;
  /** Taille CSS de la capture (pixels du PNG / densité). */
  width?: number;
  height?: number;
  /** Rendu identique au repos : pas de capture. */
  same?: boolean;
  note?: string;
};

export type StatesPageRef = { route: string; routeKey: string; url: string };

/** Un type d'élément (composant + style + rôle), capturé une fois par langue et par écran. */
export type StatesItem = {
  /** Clé du type : `composant|style|rôle|type|drapeaux|rendu`. */
  key: string;
  /** Base des noms de fichier : slug du libellé + empreinte de la clé. */
  file: string;
  label: string;
  component: string;
  /** Texte visible ou libellé accessible de l'exemplaire capturé. */
  text: string;
  locale: string;
  viewport: string;
  /** Persona de la session (`personas`) ; absente sans personas. */
  persona?: string;
  /** Page où l'exemplaire a été capturé. */
  page: StatesPageRef;
  /** Nombre d'éléments de ce type sur cette page. */
  occurrences: number;
  /** Autres pages (`routeKey`) où le type apparaît aussi. */
  alsoOn: string[];
  states: Partial<Record<StateKey, StateShot>>;
  error?: string;
  /** Iframe de l'élément (nom, sinon URL) ; absent pour la page elle-même. */
  frame?: string;
  /** Caché au repos : montré au survol (`hover`) ou au focus (`focus`) de l'élément ou d'un parent. */
  reveal?: "hover" | "focus";
  /**
   * Montré en JS par un autre élément (bulle, popover, panneau) : libellé et texte du déclencheur,
   * action qui le montre. Posé sur le contenu apparu et sur les éléments capturés dedans.
   */
  shownBy?: { trigger: string; text: string; action: "hover" | "click" };
  /**
   * Pris à la demande pour cette page (`refresh --variants`) : le même type peut aussi avoir un
   * élément sur une autre page, et seuls les états demandés sont là.
   */
  variants?: true;
};

/** Bilan d'une page. */
export type StatesPage = StatesPageRef & {
  locale: string;
  viewport: string;
  persona?: string;
  /** Types repérés sur la page. */
  found: number;
  /** Types nouveaux, capturés ici. */
  captured: number;
  /** Types déjà capturés sur une autre page. */
  duplicates: number;
  /** Limite `--states-max` ou `--states-time` atteinte. */
  truncated: boolean;
  ms: number;
};

export type StatesJson = { items: StatesItem[]; pages: StatesPage[] };
