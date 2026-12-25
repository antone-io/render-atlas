import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import type http from "node:http";
import path from "node:path";
import { createInterface } from "node:readline";

import { captureOptions, readFlags } from "../capture/options.js";
import type { ResolvedConfig } from "../config/load-config.js";
import type { LauncherInfo, RunRequest, RunStatus } from "./launcher-types.js";
import { findLatestReport } from "./view-server.js";

/** Lignes de log gardées en mémoire (`logTotal` compte tout). */
const MAX_LOG = 5000;
/** Une ligne trop longue (JSON, trace) est coupée : le log reste lisible. */
const MAX_LINE = 4000;
/** Corps d'une requête : quelques options, jamais plus. */
const MAX_BODY = 16 * 1024;
/** Délai entre SIGINT (la CLI révoque la session) et SIGKILL. */
const KILL_AFTER_MS = 10_000;
const REPORT_LINE = /^\[render-atlas\] report: (.+)$/;
/** Ligne du début de la capture : `[render-atlas] 12 captures, 4 workers → reports/…`. */
const LIVE_LINE = /^\[render-atlas\] \d+ captures, \d+ workers → (.+)$/;

/** Erreur rendue au client avec son code HTTP. */
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function stringList(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string" && v.length > 0)) {
    throw new Error(`${name}: list of names`);
  }
  return value as string[];
}

function integer(value: unknown, name: string): string {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new Error(`${name}: integer`);
  return String(value);
}

function bool(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${name}: true or false`);
  return value;
}

/**
 * Options de la page → flags de `render-atlas capture`. Le corps vient du navigateur :
 * chaque champ est vérifié ici, puis les valeurs le sont par `captureOptions` comme en CLI.
 * Champs inconnus ignorés : le contrat peut gagner des champs.
 */
export function runRequestToFlags(body: unknown): string[] {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Body: JSON object expected");
  const req = body as Record<keyof RunRequest, unknown>;
  const flags: string[] = [];
  if (req.only !== undefined && req.only !== "") {
    if (typeof req.only !== "string" || req.only.length > 1000)
      throw new Error("only: text (1000 characters max)");
    flags.push("--only", req.only);
  }
  if (req.locales !== undefined) {
    const list = stringList(req.locales, "locales");
    if (list.length) flags.push("--locale", list.join(","));
  }
  if (req.viewports !== undefined) {
    const list = stringList(req.viewports, "viewports");
    if (list.length) flags.push("--viewport", list.join(","));
  }
  if (req.workers !== undefined) flags.push("--workers", integer(req.workers, "workers"));
  if (req.scale !== undefined) flags.push("--scale", integer(req.scale, "scale"));
  if (req.states !== undefined && bool(req.states, "states")) {
    flags.push("--states");
    if (req.statesMax !== undefined)
      flags.push("--states-max", integer(req.statesMax, "statesMax"));
    if (req.statesTime !== undefined)
      flags.push("--states-time", integer(req.statesTime, "statesTime"));
  }
  if (req.scenarios !== undefined && bool(req.scenarios, "scenarios")) flags.push("--scenarios");
  if (req.personas !== undefined) {
    const list = stringList(req.personas, "personas");
    if (list.length) flags.push("--persona", list.join(","));
  }
  return flags;
}

/** Commande à copier : valeurs entre apostrophes dès qu'elles ont un caractère du shell. */
export function commandLine(flags: string[]): string {
  const quote = (v: string) => (/^[\w./,:=@%+-]+$/.test(v) ? v : `'${v.replace(/'/g, "'\\''")}'`);
  return ["render-atlas", "capture", ...flags.map(quote)].join(" ");
}

/**
 * Requête de l'API acceptée ? Host : 127.0.0.1 ou localhost sur le port du serveur (DNS rebinding).
 * POST : JSON seulement, et Origin absent ou local (un autre site ne peut pas lancer de capture).
 */
export function checkApiRequest(req: http.IncomingMessage): HttpError | null {
  const port = req.socket.localPort;
  const allowed = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!allowed.includes(String(req.headers.host ?? "").toLowerCase()))
    return new HttpError(403, "Host not allowed");
  if (req.method !== "POST") return null;
  const type = String(req.headers["content-type"] ?? "")
    .split(";")[0]!
    .trim()
    .toLowerCase();
  if (type !== "application/json")
    return new HttpError(415, "Content-Type must be application/json");
  const origin = req.headers.origin;
  if (origin !== undefined && !allowed.map((h) => `http://${h}`).includes(origin.toLowerCase())) {
    return new HttpError(403, "Origin not allowed");
  }
  return null;
}

function readBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        // Reste du corps lu sans le garder : la réponse 413 part quand même.
        req.removeAllListeners("data");
        req.resume();
        reject(new HttpError(413, `Body larger than ${MAX_BODY} bytes`));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError(400, "Body: invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(data));
}

type Run = Omit<RunStatus, "log" | "logStart"> & {
  lines: string[];
  child: ChildProcess | null;
  stopping: boolean;
};

export type Launcher = {
  /** Répond aux requêtes `/api/` ; rend false pour les autres. */
  handle: (req: http.IncomingMessage, res: http.ServerResponse) => boolean;
  /**
   * Dossier absolu du rapport servi sous `/atlas/` : celui de la capture en cours dès que ses
   * données live existent, sinon le dernier rapport fini. Null si aucun.
   */
  reportDir: () => string | null;
  /** Une capture tourne : la galerie relit les données chaque seconde. */
  live: () => boolean;
  info: () => LauncherInfo;
  /** Arrête la capture en cours (SIGINT, puis SIGKILL après 10 s) et attend sa fin. */
  stop: () => Promise<void>;
};

/**
 * Lanceur de `render-atlas ui` : une capture à la fois, dans un processus enfant
 * (`node cli.js capture … --no-serve`). Valeurs passées dans argv, jamais par un shell.
 */
export function createLauncher(input: {
  config: ResolvedConfig;
  /** Dossier du projet : cwd de l'enfant, base des chemins rendus. */
  cwd: string;
  /** `cli.js` du paquet. */
  cliPath: string;
  /** `--config` donné à `ui`, transmis tel quel à l'enfant. */
  configArg?: string;
  /** Chaque ligne du log de la capture, dès qu'elle arrive (terminal de `ui`). */
  onLine?: (line: string) => void;
}): Launcher {
  const { config, cwd, cliPath } = input;
  const configFlags = input.configArg ? ["--config", input.configArg] : [];
  let latest = findLatestReport(config.outDir);
  // Dossier de la capture en cours (absolu), connu dès sa première ligne de log.
  let liveDir: string | null = null;
  let run: Run | null = null;
  let nextId = 1;
  let exited: Promise<void> = Promise.resolve();
  const rel = (dir: string) => path.relative(cwd, dir) || ".";

  function status(since = 0): RunStatus | null {
    if (!run) return null;
    const { lines, child: _child, stopping: _stopping, ...rest } = run;
    const first = run.logTotal - lines.length;
    const logStart = Math.min(Math.max(since, first), run.logTotal);
    return { ...rest, log: lines.slice(logStart - first), logStart };
  }

  function info(): LauncherInfo {
    // `states` demandé seulement pour lire ses limites par défaut.
    const defaults = captureOptions({ states: "true" }, config);
    return {
      version: 1,
      configFile: rel(config.file),
      locales: config.locales,
      viewports: Object.keys(config.viewports),
      scenarios: Object.keys(config.scenarios).length > 0,
      personas: config.personas.map((p) => ({ id: p.id, label: p.label ?? p.id })),
      defaults: {
        workers: defaults.workers,
        scale: defaults.scale,
        statesMax: defaults.states!.max,
        statesTime: defaults.states!.timeoutMs / 1000,
        locales: defaults.locales,
        viewports: defaults.viewports,
        personas: defaults.personas,
      },
      run: status(),
      latestReport: latest ? rel(latest) : null,
    };
  }

  function start(body: unknown): RunStatus {
    if (run?.state === "running") throw new HttpError(409, "A capture is already running");
    let flags: string[];
    try {
      flags = runRequestToFlags(body);
      // Mêmes règles que la CLI : une option refusée ici l'aurait été par l'enfant.
      captureOptions(readFlags([...flags, ...configFlags]).flags, config);
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    const before = latest;
    const current: Run = {
      id: nextId++,
      state: "running",
      startedAt: new Date().toISOString(),
      command: commandLine([...flags, ...configFlags]),
      lines: [],
      logTotal: 0,
      child: null,
      stopping: false,
    };
    run = current;
    const push = (line: string) => {
      input.onLine?.(line);
      current.lines.push(line.length > MAX_LINE ? `${line.slice(0, MAX_LINE)}…` : line);
      current.logTotal++;
      if (current.lines.length > MAX_LOG) current.lines.splice(0, current.lines.length - MAX_LOG);
      const match = REPORT_LINE.exec(line);
      if (match) current.reportDir = rel(path.resolve(cwd, match[1]!.trim()));
      const liveMatch = LIVE_LINE.exec(line);
      if (liveMatch) {
        liveDir = path.resolve(cwd, liveMatch[1]!.trim());
        current.reportDir ??= rel(liveDir);
      }
    };
    // Groupe de processus à part : le Ctrl+C du terminal ne touche pas l'enfant, `stop`
    // lui envoie un seul SIGINT (un second couperait la révocation de la session).
    const child = spawn(
      process.execPath,
      [cliPath, "capture", ...flags, "--no-serve", ...configFlags],
      {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
        detached: process.platform !== "win32",
      },
    );
    current.child = child;
    for (const stream of [child.stdout, child.stderr])
      createInterface({ input: stream }).on("line", push);
    exited = new Promise((resolve) => {
      const finish = (exitCode: number | null) => {
        if (current.state !== "running") return resolve();
        current.child = null;
        current.exitCode = exitCode;
        current.endedAt = new Date().toISOString();
        current.state = current.stopping ? "stopped" : exitCode === 0 ? "done" : "failed";
        if (!current.reportDir) {
          const found = findLatestReport(config.outDir);
          if (found && found !== before) current.reportDir = rel(found);
        }
        const dir = current.reportDir ? path.resolve(cwd, current.reportDir) : null;
        if (dir && existsSync(path.join(dir, "summary.json"))) latest = dir;
        liveDir = null;
        resolve();
      };
      child.on("error", (error) => {
        push(`[render-atlas] ✗ capture not started: ${error.message}`);
        finish(null);
      });
      child.on("close", (code) => finish(code));
    });
    return status()!;
  }

  async function stop(): Promise<void> {
    const current = run;
    if (!current?.child || current.state !== "running") return exited;
    if (!current.stopping) {
      current.stopping = true;
      const child = current.child;
      child.kill("SIGINT");
      const timer = setTimeout(() => child.kill("SIGKILL"), KILL_AFTER_MS);
      void exited.finally(() => clearTimeout(timer));
    }
    return exited;
  }

  async function route(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    pathname: string,
    url: URL,
  ) {
    const refused = checkApiRequest(req);
    if (refused) throw refused;
    const since = Number(url.searchParams.get("since") ?? 0) || 0;
    const key = `${req.method} ${pathname}`;
    if (key === "GET /api/launcher") return sendJson(res, 200, info());
    if (key === "GET /api/run") {
      const current = status(since);
      if (!current) throw new HttpError(404, "No run yet");
      return sendJson(res, 200, current);
    }
    if (key === "POST /api/run") return sendJson(res, 200, start(await readBody(req)));
    if (key === "POST /api/stop") {
      await readBody(req);
      if (!run) throw new HttpError(404, "No run yet");
      void stop();
      return sendJson(res, 200, status(since));
    }
    throw new HttpError(404, "Unknown endpoint");
  }

  function handle(req: http.IncomingMessage, res: http.ServerResponse): boolean {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/")) return false;
    route(req, res, url.pathname, url).catch((error: unknown) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (!res.headersSent) sendJson(res, status, { error: (error as Error).message });
    });
    return true;
  }

  const running = () => run?.state === "running";
  const reportDir = () =>
    running() && liveDir && existsSync(path.join(liveDir, "atlas-data.js")) ? liveDir : latest;
  return { handle, reportDir, live: running, info, stop };
}
