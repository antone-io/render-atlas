/**
 * Source du rapport. Pages écrites dans le dossier du rapport (file:// ou `render-atlas view`) :
 * les JSON sont dans `atlas-data.js` (`window.__ATLAS_DATA__`), car file:// interdit fetch,
 * et les images sont à côté des pages. En `next dev` : JSON et images sous `/atlas/`.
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

/** URL d'un fichier du rapport (capture PNG), chaque segment encodé. */
export function reportUrl(file: string): string {
  const encoded = file.split("/").map(encodeURIComponent).join("/");
  return embeddedData() ? encoded : `/atlas/${encoded}`;
}

/** Lien vers une vue : `states.html` dans le rapport, `/states/` en dev. */
export function viewHref(view: ReportView): string {
  if (embeddedData()) return `${view}.html`;
  return view === "index" ? "/" : `/${view}/`;
}
