import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";

import { readLiveJson } from "../report/read-report.js";
import type { StaleReport } from "../report/stale-types.js";
import { staleReport } from "../sources/stale.js";
import { checkApiRequest, sendJson } from "./http.js";
import { findReport, reportHistory } from "./reports.js";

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

/** Fichier demandé dans `root`, ou null s'il sort du dossier (lien compris) ou n'existe pas. */
export function resolveInside(root: string, urlPath: string): string | null {
  try {
    const full = path.resolve(root, `.${path.posix.normalize(`/${decodeURIComponent(urlPath)}`)}`);
    if (full !== root && !full.startsWith(root + path.sep)) return null;
    const candidates = [full, path.join(full, "index.html"), `${full}.html`];
    const file = candidates.find((c) => existsSync(c) && statSync(c).isFile());
    if (!file) return null;
    return realpathSync(file).startsWith(realpathSync(root) + path.sep) ? file : null;
  } catch {
    // Encodage cassé, octet nul, fichier supprimé entre-temps : introuvable.
    return null;
  }
}

/**
 * Chemin de la visionneuse du paquet pour une URL, null pour un 404.
 * Les pages chargent `./_next/…` en relatif (`/canvas/_next/…`) : ramené à `/_next/…`.
 * `/pages/` : la vue Pages, comme `/`. `/canvas.html`… : adresses des pages du rapport.
 * `atlas-data.js` jamais servi : la visionneuse lit alors `/atlas/*.json`, le rapport du moment.
 */
export function galleryPath(urlPath: string): string | null {
  if (path.posix.basename(urlPath) === "atlas-data.js") return null;
  const next = urlPath.indexOf("/_next/");
  if (next >= 0) return urlPath.slice(next);
  if (urlPath === "/pages" || urlPath.startsWith("/pages/"))
    return urlPath.slice("/pages".length) || "/";
  return urlPath.replace(/^\/(states|scenarios|canvas)\.html$/, "/$1/index.html");
}

/** Mode `ui` : `/` est la page lanceur (`run/index.html`), la vue Pages est sous `/pages/`. */
export function launcherPath(urlPath: string): string | null {
  return urlPath === "/" || urlPath === "/index.html" ? "/run/index.html" : galleryPath(urlPath);
}

/** Sans lanceur (`view`, `capture`), sa page n'aurait pas d'API : 404. */
function viewPath(urlPath: string): string | null {
  return /^\/run(\/(index\.html)?)?$/.test(urlPath) ? null : galleryPath(urlPath);
}

type ServerInput = {
  /** Dossier du rapport, ou fonction relue à chaque requête (`ui` : il change après un run). */
  reportDir: string | (() => string | null);
  /** Dossier des rapports : historique (`/api/reports`) et versions (`/reports/<id>/`). */
  outDir?: string;
  viewerDir: string;
  port: number;
  host?: string;
  /** Appelé avant les fichiers : rend true s'il a répondu (API du lanceur). */
  handle?: (req: http.IncomingMessage, res: http.ServerResponse) => boolean;
  /** Mode `ui` : URLs de `launcherPath`. */
  launcher?: boolean;
  /** Capture en cours : en-tête `x-atlas-live: 1` sur ses fichiers, la galerie les relit. */
  live?: () => boolean;
  /**
   * Dossier de la capture en cours. Absent : `reportDir`. `ui` le donne, car il sert encore le
   * rapport d'avant pendant que la nouvelle capture ouvre sa session.
   */
  liveDir?: () => string | null;
  /** Mode `ui` : capture en cours et dernier rafraîchissement (`/api/stale`). */
  activity?: () => NonNullable<StaleReport["launcher"]>;
};

function notFound(res: http.ServerResponse, headers: Record<string, string> = {}): void {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8", ...headers });
  res.end("Not found");
}

function sendFile(res: http.ServerResponse, file: string, headers: Record<string, string>): void {
  res.writeHead(200, {
    "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
    ...headers,
  });
  // Fichier supprimé pendant la lecture : la réponse est coupée, pas le serveur. Image abandonnée
  // par le navigateur (défilement) : `pipeline` ferme le fichier, `pipe` le laisserait ouvert.
  pipeline(createReadStream(file), res, () => undefined);
}

/** Fichier d'un rapport (`name` : chemin après `/atlas/` ou `/reports/<id>/`, encodé). */
function sendReportFile(
  res: http.ServerResponse,
  reportDir: string | null,
  name: string,
  live: boolean,
  extra: Record<string, string> = {},
): void {
  const headers: Record<string, string> = {
    ...extra,
    "cache-control": "no-store",
    ...(live ? { "x-atlas-live": "1" } : {}),
  };
  const file = reportDir && resolveInside(reportDir, name);
  if (file) return sendFile(res, file, headers);
  // Rapport en cours, ou tué : ses JSON ne sont que dans `atlas-data.js`.
  const value =
    reportDir && /^[a-z-]+\.json$/.test(name) ? readLiveJson(reportDir, name, live) : undefined;
  if (value === undefined) return notFound(res, headers);
  res.writeHead(200, { "content-type": MIME[".json"]!, ...headers });
  res.end(JSON.stringify(value));
}

/**
 * Sert la visionneuse (export statique Next.js), le rapport du moment sous `/atlas/` et les
 * autres versions sous `/reports/<id>/`.
 * Écoute sur 127.0.0.1 seulement : les captures montrent des données locales.
 */
export function startViewServer(input: ServerInput): Promise<http.Server> {
  const viewerDir = path.resolve(input.viewerDir);
  const outDir = input.outDir ? path.resolve(input.outDir) : null;
  const getReportDir = () => {
    const dir = typeof input.reportDir === "function" ? input.reportDir() : input.reportDir;
    return dir && path.resolve(dir);
  };
  const isLive = () => Boolean(input.live?.());
  const getLiveDir = () => {
    if (!isLive()) return null;
    return input.liveDir ? input.liveDir() : getReportDir();
  };

  /**
   * Rapport du moment. `x-atlas-report` : son id, pour que la galerie demande les images de cette
   * version, même quand une autre capture prend sa place sous `/atlas/`.
   */
  function sendCurrent(res: http.ServerResponse, name: string): void {
    const dir = getReportDir();
    const id = encodeURIComponent(path.basename(dir ?? ""));
    const liveDir = getLiveDir();
    const listed = outDir && dir && findReport(outDir, id, liveDir) === dir;
    sendReportFile(res, dir, name, dir !== null && dir === liveDir, {
      // Même avant ses premières données : la galerie relit, et passe à la nouvelle capture.
      ...(isLive() ? { "x-atlas-live": "1" } : {}),
      ...(listed ? { "x-atlas-report": id } : {}),
    });
  }

  /** Images obsolètes du rapport `?report=<id>`, sinon du rapport courant. */
  function sendStale(res: http.ServerResponse, id: string | null): void {
    const dir =
      id && outDir ? findReport(outDir, encodeURIComponent(id), getLiveDir()) : getReportDir();
    if (id && !dir) return sendJson(res, 404, { error: "Unknown report" });
    const report: StaleReport = dir
      ? staleReport(dir)
      : { version: 1, report: null, revision: null, pages: {}, causes: [] };
    sendJson(res, 200, { ...report, ...(input.activity ? { launcher: input.activity() } : {}) });
  }

  /** Historique, versions et images obsolètes, en lecture seule. Rend false pour une autre URL. */
  function history(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    const urlPath = url.pathname;
    const match = /^\/reports\/([^/]+)\/(.+)$/.exec(urlPath);
    if (urlPath !== "/api/reports" && urlPath !== "/api/stale" && !match) return false;
    // Même garde que l'API : un autre site ne peut pas lire les versions (DNS rebinding).
    const refused = checkApiRequest(req);
    if (refused) sendJson(res, refused.status, { error: refused.message });
    else if (req.method !== "GET" && req.method !== "HEAD")
      sendJson(res, 405, { error: "Read only" });
    else if (urlPath === "/api/stale") sendStale(res, url.searchParams.get("report"));
    else if (!match)
      sendJson(
        res,
        200,
        outDir
          ? reportHistory(outDir, getReportDir(), getLiveDir() !== null)
          : { version: 1, current: null, reports: [] },
      );
    else {
      const liveDir = getLiveDir();
      const dir = outDir && findReport(outDir, match[1]!, liveDir);
      // Données et images seulement : les pages d'un vieux rapport ne tournent pas ici.
      if (dir && /\.(json|png)$/.test(match[2]!))
        sendReportFile(res, dir, match[2]!, dir === liveDir);
      else notFound(res);
    }
    return true;
  }

  function answer(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = new URL(req.url ?? "/", "http://localhost");
    const urlPath = url.pathname;
    if (history(req, res, url) || input.handle?.(req, res)) return;
    if (urlPath.startsWith("/atlas/")) {
      // Même garde que `/reports/` : ce sont les mêmes captures.
      const refused = checkApiRequest(req);
      if (refused) return sendJson(res, refused.status, { error: refused.message });
      return sendCurrent(res, urlPath.slice("/atlas/".length));
    }
    const viewerPath = input.launcher ? launcherPath(urlPath) : viewPath(urlPath);
    const file = viewerPath && resolveInside(viewerDir, viewerPath);
    if (!file) return notFound(res);
    sendFile(res, file, {
      // `_next/` : noms versionnés par Next. Pages : relues, car `/` change selon la commande
      // (`ui`, `view`) et selon la version du paquet, sur la même adresse.
      "cache-control": viewerPath.startsWith("/_next/") ? "public, max-age=300" : "no-cache",
    });
  }

  const server = http.createServer((req, res) => {
    try {
      answer(req, res);
    } catch {
      // URL invalide (`//`) : une requête ne doit jamais arrêter la capture qui sert la galerie.
      if (!res.headersSent) res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      res.end("Bad request");
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(input.port, input.host ?? "127.0.0.1", () => resolve(server));
  });
}
