import type { BrowserContext } from "playwright";

import type { Mocks } from "../capture/mocks/types.js";
import type { Scenario } from "../capture/scenarios/types.js";

export type Viewport = { width: number; height: number };

/** Route à capturer, fournie par l'adaptateur `routes`. */
export type AtlasRoute = {
  /** Route canonique, segments dynamiques entre crochets : `/projects/[slug]`. */
  path: string;
  /** Chemin par langue quand il diffère de `path` : `{ fr: "/projets/[slug]" }`. */
  localized?: Record<string, string>;
};

/**
 * Compte de test (`personas`) : une session par persona, captures rangées sous `<id>/`.
 * Les autres champs sont libres et passés tels quels à `session`, `data`, `segments` et `auth`.
 */
export type Persona = {
  /** Identifiant kebab-case : dossier du rapport et valeur de `--persona`. */
  id: string;
  /** Nom lisible dans la galerie. Défaut : `id`. */
  label?: string;
  [key: string]: unknown;
};

/** Session créée avant les captures (jeton, cookie…). Jamais affichée ni écrite sur disque. */
export type Session = Record<string, unknown>;

/** Données locales lues une fois (slugs, ids) pour remplir les segments dynamiques. */
export type SampleData = Record<string, unknown>;

export type SegmentContext = {
  /** Route canonique en cours. */
  route: string;
  data: SampleData;
  session: Session | null;
  /** Persona en cours, absente sans `personas` dans la config. */
  persona?: Persona;
};

/** Valeurs d'un segment dynamique, ou raison de ne pas capturer la route. */
export type SegmentResult = string[] | { skip: string };

export type AuthCookie = Parameters<BrowserContext["addCookies"]>[0][number];

/** État du navigateur posé avant chaque page avec session. */
export type AuthState = {
  cookies?: Array<Omit<AuthCookie, "domain" | "path" | "url"> & { domain?: string; path?: string }>;
  localStorage?: Array<{ name: string; value: string }>;
};

export type SessionAdapter = {
  /** Reçoit la persona en cours (absente sans `personas` dans la config). */
  create(persona?: Persona): Promise<Session>;
  /** Rend true si la session est bien révoquée. */
  revoke?(session: Session): Promise<boolean>;
};

/** Réglages d'une capture pleine page (`screenshot`, ou `screenshotRoutes` par route). */
export type ScreenshotSettings = {
  /** Page entière, sinon seulement la partie visible à l'écran. Défaut : true. */
  fullPage?: boolean;
  /** Valeur de `prefers-color-scheme`. Défaut : celle du navigateur (`light`). */
  colorScheme?: "light" | "dark";
  /** Sélecteur attendu (visible) avant la capture. Absent à la fin du délai : avertissement. */
  waitFor?: string;
  /** Défile la page avant la capture : images et sections chargées au défilement. Défaut : false. */
  scroll?: boolean;
  /** Pause juste avant la capture, en ms. Défaut : 0. */
  delayMs?: number;
  /** Attente maximale d'une page au repos, puis de `waitFor`, en ms. Défaut : 40000. */
  timeoutMs?: number;
  /** Sélecteurs masqués, en plus de `ignore`. */
  hide?: string[];
};

/** Valeurs des options de la CLI quand le flag est absent. Le flag gagne toujours. */
export type CaptureDefaults = {
  locales?: string[] | "all";
  viewports?: string[] | "all";
  personas?: string[] | "all";
  workers?: number;
  scale?: 1 | 2 | 3;
  /** `--states-max`. */
  statesMax?: number;
  /** `--states-time`, en secondes. */
  statesTime?: number;
};

/** Code suivi pour dire quelles images sont obsolètes (`sources`). */
export type SourcesSettings = {
  /** Dossier `app/` de Next.js, relatif au fichier de config. Défaut : `src/app`, sinon `app`. */
  appDir?: string;
  /** Fichiers ou dossiers dont toutes les pages dépendent sans les importer (contenu, thème). */
  include?: string[];
};

export type RoutesContext = {
  /** Dossier où se trouve le fichier de config. */
  root: string;
};

export interface AtlasConfig {
  /** Adresse de l'app locale : `http://my-app.localhost`. */
  baseUrl: string;
  /** Hôtes permis. Défaut : localhost, 127.0.0.1, ::1 et tout `*.localhost`. */
  allowedHosts?: string[];
  /** Dossier des rapports, relatif au fichier de config. Défaut : `reports/screenshots`. */
  outDir?: string;
  /** Langues. La première est la langue par défaut. Défaut : une seule langue, `default`. */
  locales?: string[];
  /** Préfixe de langue dans l'URL (comme next-intl). Défaut : `as-needed`. */
  localePrefix?: "as-needed" | "always" | "never";
  /** Tailles d'écran. Défaut : desktop 1440×900, mobile 390×844. */
  viewports?: Record<string, Viewport>;
  /** Valeurs par défaut des options de la CLI et du lanceur (langues, écrans, workers…). */
  defaults?: CaptureDefaults;
  /** Réglages de toutes les captures. */
  screenshot?: ScreenshotSettings;
  /**
   * Réglages par route canonique (`/projects/[slug]`), ou `/admin/*` pour la page et ses sous-pages.
   * Appliqués dans l'ordre par-dessus `screenshot` : le dernier gagne, les `hide` s'ajoutent.
   */
  screenshotRoutes?: Record<string, ScreenshotSettings>;
  /** Liste des routes, ou adaptateur (`nextIntlRoutes`, `nextAppRoutes`). */
  routes: AtlasRoute[] | ((context: RoutesContext) => AtlasRoute[] | Promise<AtlasRoute[]>);
  /** Pages ouvertes sans session (connexion, inscription…). */
  guestRoutes?: string[];
  /** Pages non capturées, avec la raison : `{ "/reset-password": "token required" }`. */
  skipRoutes?: Record<string, string>;
  /**
   * Comptes de test : une session par persona (créée avant ses captures, révoquée après).
   * `--persona <id>|all` choisit ; défaut : la première. Absent : une seule session, comme avant.
   */
  personas?: Persona[];
  /** Session créée au début (une par persona), révoquée à la fin. */
  session?: SessionAdapter;
  /** Données locales lues une fois, après la session (une fois par persona). */
  data?: (session: Session | null, persona?: Persona) => SampleData | Promise<SampleData>;
  /** Valeurs des segments dynamiques (`[slug]`, `[id]`…). */
  segments?: (
    segment: string,
    context: SegmentContext,
  ) => SegmentResult | undefined | Promise<SegmentResult | undefined>;
  /** Cookies et localStorage des pages avec session. */
  auth?: (
    session: Session | null,
    data: SampleData,
    context: { baseUrl: string; persona?: Persona },
  ) => AuthState;
  /** Sélecteurs masqués sur chaque capture (outils de dev, overlays). */
  ignore?: string[];
  /** Sélecteurs d'un chargement visible (skeletons, spinners) : la capture les attend. */
  loading?: string[];
  /** Routes (préfixes) où les chargements sont montrés en démo : ils ne bloquent pas. */
  demoLoaders?: string[];
  /** Morceaux d'URL des requêtes attendues. Défaut : toutes les requêtes fetch et XHR. */
  requests?: string[];
  /**
   * Erreurs connues, par morceau de texte (`"ws://localhost:6001"`) : ni avertissement, ni nouvel
   * essai de la page. Vaut pour les erreurs JS, de console et de requête.
   */
  ignoreErrors?: string[];
  /** Attribut qui porte le nom du composant (posé par render-picker). Défaut : `data-component`. */
  componentAttribute?: string;
  /** Scénarios par route canonique (`--scenarios`). */
  scenarios?: Record<string, Scenario[]>;
  /** Textes de l'app par langue, pour les libellés `{ t: "clé" }` des scénarios. */
  messages?: (locale: string) => Record<string, unknown> | Promise<Record<string, unknown>>;
  /**
   * Réponses simulées par route canonique (`/invite/[token]`), pour la capture de la page, ses
   * états et ses scénarios. Requêtes du navigateur seulement, pas celles du serveur de l'app.
   */
  mocks?: Record<string, Mocks>;
  /** Écritures permises pendant les scénarios (morceau d'URL ou nom d'opération GraphQL). */
  allowWrites?: string[];
  /**
   * Suivi du code de chaque page : la galerie marque les images dont le code a changé depuis la
   * capture. `false` : pas de suivi. Défaut : fichier de la page, layouts et imports.
   */
  sources?: SourcesSettings | false;
  /**
   * `--states` : parcourt aussi le contenu des iframes visibles. Défaut : false (le contenu d'une
   * iframe est souvent un site tiers ; ce qui est posé par-dessus reste capturé).
   */
  statesFrames?: boolean;
}
