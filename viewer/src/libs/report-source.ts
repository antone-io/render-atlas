/**
 * Source du rapport : seul endroit qui connaît ses URLs.
 * - Pages écrites dans le dossier du rapport (file://) : les JSON sont dans `atlas-data.js`
 *   (`window.__ATLAS_DATA__`), car file:// interdit fetch, et les images sont à côté des pages.
 * - Modes servis (`ui`, `view`, galerie live, `next dev`) : JSON et images sous `/atlas/` (rapport
 *   courant du serveur), ou sous `/reports/<id>/` quand l'URL choisit une version (`?report=<id>`).
 * Sans import : aussi lu par des fichiers testés par Vitest depuis la racine du dépôt.
 */
declare global {
  interface Window {
    __ATLAS_DATA__?: Record<string, unknown>;
  }
}

export type ReportView = "index" | "states" | "scenarios" | "canvas";

export function embeddedData(): Record<string, unknown> | null {
  return typeof window !== "undefined" ? (window.__ATLAS_DATA__ ?? null) : null;
}

/** Évènement envoyé quand `atlas-data.js` a été relu (capture en cours). */
export const LIVE_EVENT = "atlas-data";
const LIVE_MS = 1000;
let liveTimer: number | null = null;

// Mode servi (`render-atlas ui`) : capture en cours signalée par l'en-tête `x-atlas-live`.
let servedLive = false;

/** Capture en cours : `atlas-data.js` avec `__live`, ou en-tête `x-atlas-live` du serveur. */
export function isLive(): boolean {
  return embeddedData()?.__live === true || servedLive;
}

/** Note l'état live lu dans une réponse du serveur ; prévient la barre (badge) s'il change. */
export function setServedLive(live: boolean): void {
  if (live === servedLive) return;
  servedLive = live;
  window.dispatchEvent(new Event(LIVE_EVENT));
}

/**
 * Relit `atlas-data.js` chaque seconde tant que la capture tourne (balise script : file://
 * interdit fetch), puis envoie `LIVE_EVENT`. S'arrête quand le fichier n'a plus `__live`.
 */
export function startLiveReload(): void {
  if (liveTimer !== null || !isLive()) return;
  let pending = false;
  liveTimer = window.setInterval(() => {
    if (pending) return;
    pending = true;
    const script = document.createElement("script");
    script.src = `atlas-data.js?t=${Date.now()}`;
    const done = () => {
      pending = false;
      script.remove();
    };
    script.onload = () => {
      done();
      window.dispatchEvent(new Event(LIVE_EVENT));
      if (!isLive() && liveTimer !== null) {
        window.clearInterval(liveTimer);
        liveTimer = null;
      }
    };
    script.onerror = done;
    document.head.append(script);
  }, LIVE_MS);
}

/** Paramètre d'URL de la version affichée. */
const REPORT_PARAM = "report";

/**
 * Version demandée par l'URL, null sans `?report=` : rapport courant du serveur. Un id est un nom
 * de dossier : une valeur avec un `/`, ou `..`, sortirait de `/reports/`, elle est ignorée.
 */
export function reportIdFrom(search: string): string | null {
  const id = new URLSearchParams(search).get(REPORT_PARAM);
  return id && !/[/\\]/.test(id) && id !== "." && id !== ".." ? id : null;
}

/** Version affichée. En file://, toujours null : les données sont celles du dossier ouvert. */
export function currentReportId(): string | null {
  if (typeof window === "undefined" || embeddedData()) return null;
  return reportIdFrom(window.location.search);
}

/** Même lien, avec la version : les vues restent sur le rapport choisi. */
export function withReport(href: string, id: string | null): string {
  return id ? `${href}?${REPORT_PARAM}=${encodeURIComponent(id)}` : href;
}

// Version des données lues sous `/atlas/` (en-tête `x-atlas-report`, id déjà encodé).
let servedReport: string | null = null;

/** Note la version des données reçues, avant de les afficher. */
export function setServedReport(encodedId: string | null): void {
  servedReport = encodedId;
}

/** Id de la version affichée, null si elle n'a pas d'adresse à elle (rapport hors de `outDir`). */
export function displayedReport(): string | null {
  return currentReportId() ?? (servedReport ? decodeURIComponent(servedReport) : null);
}

/** Évènement envoyé quand le serveur a réécrit le rapport affiché (pages rafraîchies). */
export const REPORT_EVENT = "atlas-report";

export function notifyReportChange(): void {
  window.dispatchEvent(new Event(REPORT_EVENT));
}

/**
 * URL d'un fichier du rapport (JSON ou PNG), chaque segment encodé. Sans version dans l'URL, les
 * JSON suivent le rapport courant, et les images restent sur la version des données affichées :
 * une autre capture peut devenir le rapport courant pendant que la page est ouverte.
 */
export function reportUrl(file: string): string {
  const encoded = file.split("/").map(encodeURIComponent).join("/");
  if (embeddedData()) return encoded;
  const chosen = currentReportId();
  const id = chosen ? encodeURIComponent(chosen) : file.endsWith(".json") ? null : servedReport;
  return id ? `/reports/${id}/${encoded}` : `/atlas/${encoded}`;
}

/**
 * Adresse d'une image pour `<img>`. Une page reprise en fin de capture réécrit le même PNG : sans la
 * date dans l'adresse, le navigateur garderait la première image dans une page déjà ouverte.
 */
export function shotUrl(file: string, capturedAt?: string): string {
  const url = reportUrl(file);
  return capturedAt ? `${url}?v=${encodeURIComponent(capturedAt)}` : url;
}

/** Lien vers une vue : `states.html` dans le rapport, `/states/` en mode servi. */
export function viewHref(view: ReportView): string {
  if (embeddedData()) return `${view}.html`;
  return view === "index" ? "/" : `/${view}/`;
}
