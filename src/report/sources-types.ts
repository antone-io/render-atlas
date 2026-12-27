/** `used` : partie utilisée par la page. Absente (ancien rapport) : tout le fichier compte. */
export type SourceFile = [file: string, hash: string, used?: string];

/**
 * Contrat de `sources.json` : le code dont dépend chaque page, tel qu'il était à sa capture.
 * Ajouter un champ est permis ; en retirer ou en renommer un change `version`.
 * Chemins et empreintes seulement : jamais le contenu d'un fichier, jamais un `.env*`.
 */
export type SourcesJson = {
  version: 1;
  /** Dossier du projet, relatif au rapport : `../../..`. */
  root: string;
  /** Dossier `app/` de Next.js, relatif au projet. */
  appDir: string;
  /**
   * `[chemin relatif au projet, empreinte]`, avec en plus, pour une feuille de style ou des textes
   * traduits, l'empreinte de la partie que la page utilise. Un même fichier y est donc plusieurs fois.
   */
  files: SourceFile[];
  /** Listes d'index dans `files`, du plus proche de la page (son fichier) au plus lointain. */
  sets: number[][];
  /** Page (`pageId`) → sa route et sa liste dans `sets`. */
  pages: Record<string, { route: string; locale: string; set: number }>;
};

/** Sources d'une page au moment de sa capture. */
export type PageSources = {
  route: string;
  locale: string;
  files: SourceFile[];
};

type PageRef = { persona?: string; locale: string; viewport: string; routeKey: string };

/** Id d'une page du rapport : `[persona/]langue/écran/routeKey`, comme son fichier. */
export function pageId(page: PageRef): string {
  return [page.persona, page.locale, page.viewport, page.routeKey].filter(Boolean).join("/");
}
