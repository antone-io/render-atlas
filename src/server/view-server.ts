import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

/** Dernier rapport (nom de dossier le plus grand) qui contient un `summary.json`. */
export function findLatestReport(outDir: string): string | null {
  if (!existsSync(outDir)) return null;
  const dirs = readdirSync(outDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(outDir, d.name, "summary.json")))
    .map((d) => d.name)
    .sort();
  const last = dirs.at(-1);
  return last ? path.join(outDir, last) : null;
}

/** Fichier demandé dans `root`, ou null s'il sort du dossier ou n'existe pas. */
export function resolveInside(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const full = path.resolve(root, `.${path.posix.normalize(`/${decoded}`)}`);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  const candidates = [full, path.join(full, "index.html"), `${full}.html`];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

/**
 * Mode `ui` : chemin de la visionneuse du paquet pour une URL, null pour un 404.
 * `/` : page lanceur (`run/index.html`). `/pages/` : galerie Pages (`index.html`).
 * Les pages chargent `./_next/…` en relatif (`/pages/_next/…`) : ramené à `/_next/…`.
 * `atlas-data.js` jamais servi : la visionneuse lit alors `/atlas/*.json`, le rapport du moment.
 */
export function launcherPath(urlPath: string): string | null {
  if (urlPath === "/" || urlPath === "/index.html") return "/run/index.html";
  if (path.posix.basename(urlPath) === "atlas-data.js") return null;
  const next = urlPath.indexOf("/_next/");
  if (next >= 0) return urlPath.slice(next);
  if (urlPath === "/pages" || urlPath.startsWith("/pages/"))
    return urlPath.slice("/pages".length) || "/";
  return urlPath;
}

/**
 * Données d'un rapport en cours, lues dans son `atlas-data.js` (réécrit chaque seconde par la
 * capture) : son `summary.json` n'existe qu'à la fin. Null si le fichier manque ou est illisible.
 */
export function readLiveData(reportDir: string): Record<string, unknown> | null {
  try {
    const text = readFileSync(path.join(reportDir, "atlas-data.js"), "utf8");
    const json = text.replace(/^\s*window\.__ATLAS_DATA__\s*=\s*/, "").replace(/;\s*$/, "");
    const data = JSON.parse(json) as unknown;
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Sert la visionneuse (export statique Next.js) et le rapport sous `/atlas/`.
 * Écoute sur 127.0.0.1 seulement : les captures montrent des données locales.
 */
export function startViewServer(input: {
  /** Dossier du rapport, ou fonction relue à chaque requête (`ui` : il change après un run). */
  reportDir: string | (() => string | null);
  viewerDir: string;
  port: number;
  host?: string;
  /** Appelé avant les fichiers : rend true s'il a répondu (API du lanceur). */
  handle?: (req: http.IncomingMessage, res: http.ServerResponse) => boolean;
  /** Mode `ui` : URLs de `launcherPath`. */
  launcher?: boolean;
  /** Capture en cours (`ui`) : en-tête `x-atlas-live: 1` sur `/atlas/`, la galerie relit. */
  live?: () => boolean;
}): Promise<http.Server> {
  const fixed = typeof input.reportDir === "string" ? path.resolve(input.reportDir) : null;
  const getReportDir = typeof input.reportDir === "function" ? input.reportDir : () => fixed;
  const viewerDir = path.resolve(input.viewerDir);
  const server = http.createServer((req, res) => {
    if (input.handle?.(req, res)) return;
    const urlPath = new URL(req.url ?? "/", "http://localhost").pathname;
    const inReport = urlPath.startsWith("/atlas/");
    const reportDir = inReport ? getReportDir() : null;
    const viewerPath = inReport ? null : input.launcher ? launcherPath(urlPath) : urlPath;
    const file = inReport
      ? reportDir && resolveInside(path.resolve(reportDir), urlPath.slice("/atlas".length))
      : viewerPath && resolveInside(viewerDir, viewerPath);
    const liveHeader: Record<string, string> =
      inReport && input.live?.() ? { "x-atlas-live": "1" } : {};
    // Rapport en cours : ses JSON ne sont encore que dans `atlas-data.js`.
    const name = urlPath.slice("/atlas/".length);
    if (!file && inReport && reportDir && /^[a-z-]+\.json$/.test(name)) {
      const value = readLiveData(path.resolve(reportDir))?.[name];
      if (value !== undefined) {
        res.writeHead(200, {
          "content-type": MIME[".json"]!,
          "cache-control": "no-store",
          ...liveHeader,
        });
        res.end(JSON.stringify(value));
        return;
      }
    }
    if (!file) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8", ...liveHeader });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
      // Rapport : relu à chaque visite. Visionneuse : fichiers versionnés par Next.
      // `atlas-data.js` : réécrit chaque seconde pendant la capture.
      "cache-control":
        inReport || path.basename(file) === "atlas-data.js" ? "no-store" : "public, max-age=300",
      ...liveHeader,
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(input.port, input.host ?? "127.0.0.1", () => resolve(server));
  });
}
