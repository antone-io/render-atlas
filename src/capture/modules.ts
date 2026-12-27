import type { Page } from "playwright";

/** Morceau de JS servi par `next dev` : `/_next/static/chunks/app/layout.js`. */
const CHUNK = /\/_next\/static\/chunks\/(.+)\.js$/;
/** Démarrage de webpack : ils ne déclarent aucun module de l'app. */
const RUNTIME = new Set(["webpack", "polyfills"]);
/** Module du navigateur : `(app-pages-browser)/./src/app/page.tsx`. */
const MODULE = /^\([\w-]+\)\/(\.{1,2}\/[^?!|]+)/;

/** Nom d'un morceau, null si l'adresse n'en est pas un. */
export function chunkOf(url: string): string | null {
  try {
    const name = CHUNK.exec(decodeURIComponent(new URL(url).pathname))?.[1];
    return name && !RUNTIME.has(name) ? name : null;
  } catch {
    return null;
  }
}

/** Chemin d'un module, relatif au dossier de Next.js. Null pour un module interne. */
export const moduleFile = (id: string): string | null => MODULE.exec(id)?.[1] ?? null;

export type ModuleWatch = {
  /** Lit les fichiers chargés jusqu'ici : à appeler avant chaque rechargement de la page. */
  read: () => Promise<void>;
  /**
   * Fichiers chargés par la page depuis son ouverture. Null si la liste n'est pas sûre : autre
   * outil que webpack (Turbopack), ou morceau demandé puis perdu dans un changement de page.
   */
  files: () => ReadonlySet<string> | null;
};

/** Suit les fichiers du projet que le navigateur charge : webpack en garde la liste dans la page. */
export function watchModules(page: Page): ModuleWatch {
  const asked = new Set<string>();
  const read = new Set<string>();
  const files = new Set<string>();
  page.on("request", (request) => {
    const chunk = chunkOf(request.url());
    if (chunk) asked.add(chunk);
  });
  return {
    read: async () => {
      const chunks = await page
        .evaluate(() => {
          type Chunk = [ids: Array<string | number>, modules: Record<string, unknown>];
          const list = (window as unknown as { webpackChunk_N_E?: Chunk[] }).webpackChunk_N_E;
          return Array.isArray(list)
            ? list.map(([ids, modules]) => ({
                ids: ids.map(String),
                modules: Object.keys(modules),
              }))
            : [];
        })
        // Page fermée ou en plein changement : ses morceaux manqueront, donc liste pas sûre.
        .catch(() => []);
      for (const { ids, modules } of chunks) {
        for (const id of ids) read.add(id);
        for (const id of modules) {
          const file = moduleFile(id);
          if (file) files.add(file);
        }
      }
    },
    files: () => (files.size && [...asked].every((chunk) => read.has(chunk)) ? files : null),
  };
}
