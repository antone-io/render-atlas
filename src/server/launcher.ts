import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import type http from "node:http";
import path from "node:path";
import { createInterface } from "node:readline";

import { captureOptions, readFlags } from "../capture/options.js";
import type { ResolvedConfig } from "../config/load-config.js";
import { pageId } from "../report/sources-types.js";
import { VARIANT_KEYS, type VariantKey } from "../report/states-types.js";
import type {
  RefreshRequest,
  RefreshStatus,
  RemoveRequest,
  UndoRequest,
  UndoResult,
} from "../report/stale-types.js";
import type { Summary } from "../report/types.js";
import { readLiveJson } from "../report/read-report.js";
import { removeShown } from "../report/shown.js";
import { moveStep } from "../report/undo.js";
import { writeReportPages } from "../report/write-pages.js";
import { stalePages } from "../sources/stale.js";
import { checkApiRequest, HttpError, sendJson } from "./http.js";
import type { LauncherInfo, RunRequest, RunStatus } from "./launcher-types.js";
import { findLatestReport, findReport } from "./reports.js";

/** Lignes de log gardées en mémoire (`logTotal` compte tout). */
const MAX_LOG = 5000;
/** Une ligne trop longue (JSON, trace) est coupée : le log reste lisible. */
const MAX_LINE = 4000;
/** Corps d'une requête : quelques options, ou la liste des pages d'un groupe du canevas. */
const MAX_BODY = 256 * 1024;
/** Délai entre SIGINT (la CLI révoque la session) et SIGKILL. */
const KILL_AFTER_MS = 10_000;
const REPORT_LINE = /^\[render-atlas\] report: (.+)$/;
/** Ligne du début de la capture : `[render-atlas] 12 captures (admin), 4 workers → reports/…`. */
const LIVE_LINE = /^\[render-atlas\] \d+ captures(?: \(.+\))?, \d+ workers → (.+)$/;
/** Une page finie : `[3/12] ✓ fr desktop index (3.2 s)`. */
const PAGE_LINE = /^\[\d+\/\d+\] /;
/** Rafraîchissement : image d'une page mise dans le rapport. */
const UPDATED_LINE = /^\[render-atlas\] ✓ updated: (.+)$/;
const ERROR_LINE = /^\[render-atlas\] ✗ (.+)$/;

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
  if (req.name !== undefined && req.name !== "") {
    if (typeof req.name !== "string") throw new Error("name: text");
    flags.push("--name", req.name);
  }
  return flags;
}

function checkVariants(variants: unknown): asserts variants is VariantKey[] | undefined {
  if (variants === undefined) return;
  if (
    !Array.isArray(variants) ||
    !variants.length ||
    !variants.every((key) => VARIANT_KEYS.includes(key as VariantKey))
  )
    throw new HttpError(400, `variants: ${VARIANT_KEYS.join(", ")}`);
}

/** États demandés par la page : seuls les mots connus arrivent à la commande. */
function variantFlags(variants: unknown): string[] {
  checkVariants(variants);
  return variants ? ["--variants", [...new Set(variants)].join(",")] : [];
}

/** Commande à copier : valeurs entre apostrophes dès qu'elles ont un caractère du shell. */
export function commandLine(flags: string[], command = "capture"): string {
  const quote = (v: string) => (/^[\w./,:=@%+-]+$/.test(v) ? v : `'${v.replace(/'/g, "'\\''")}'`);
  return ["render-atlas", command, ...flags.map(quote)].join(" ");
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

/** Pages d'un rapport, même tué avant d'écrire son `summary.json`. */
function resultsOf(dir: string): Summary["results"] {
  const file = path.join(dir, "summary.json");
  const summary = (
    existsSync(file)
      ? JSON.parse(readFileSync(file, "utf8"))
      : readLiveJson(dir, "summary.json", false)
  ) as Partial<Summary> | undefined;
  return summary?.results ?? [];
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
   * données live existent, sinon le plus récent du dossier, d'où qu'il vienne. Null si aucun.
   */
  reportDir: () => string | null;
  /** Une capture tourne : la galerie relit les données chaque seconde. */
  live: () => boolean;
  /** Dossier de la capture en cours, null avant ses premières données (session en création). */
  liveDir: () => string | null;
  info: () => LauncherInfo;
  /** Capture en cours et dernier rafraîchissement, pour `/api/stale`. */
  activity: () => { running: boolean; refresh: RefreshStatus | null };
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
  // Relu à chaque demande : une capture peut aussi être lancée dans un autre terminal.
  const latest = () => findLatestReport(config.outDir);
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
    const report = latest();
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
      latestReport: report ? rel(report) : null,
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
    return launch({
      command: commandLine([...flags, ...configFlags]),
      args: ["capture", ...flags, "--no-serve", ...configFlags],
    });
  }

  /**
   * Refait des pages dans un rapport existant. Le corps vient du navigateur : le rapport et chaque
   * page sont cherchés sur le disque, rien d'autre n'arrive à la commande.
   */
  function startRefresh(body: unknown): RunStatus {
    if (run?.state === "running") throw new HttpError(409, "A capture is already running");
    const { report, pages, variants } = (body ?? {}) as Partial<RefreshRequest>;
    const dir =
      typeof report === "string" ? findReport(config.outDir, encodeURIComponent(report)) : null;
    if (!dir) throw new HttpError(400, "report: unknown report");
    let ids: string[];
    if (pages === undefined) ids = stalePages(dir);
    else {
      try {
        ids = stringList(pages, "pages");
      } catch (error) {
        throw new HttpError(400, (error as Error).message);
      }
      const known = new Set(resultsOf(dir).map((r) => pageId(r)));
      if (ids.some((id) => !known.has(id))) throw new HttpError(400, "pages: unknown page");
    }
    if (!ids.length) throw new HttpError(400, "No page to refresh");
    const flags = [...variantFlags(variants), ...configFlags];
    // Toutes les pages obsolètes : la commande les retrouve seule, elle reste courte.
    const picked = pages === undefined ? [] : ids;
    return launch({
      command: commandLine([rel(dir), ...picked, ...flags], "refresh"),
      args: ["refresh", dir, ...picked, ...flags],
      refresh: { report: path.basename(dir), pages: ids, done: 0, state: "running" },
      reportDir: rel(dir),
    });
  }

  /** Rapport à changer sans capture. Le dossier est cherché sur le disque. */
  function reportToChange(report: unknown): string {
    const dir =
      typeof report === "string" ? findReport(config.outDir, encodeURIComponent(report)) : null;
    if (!dir) throw new HttpError(400, "report: unknown report");
    // Une capture dans un autre rapport ne gêne pas.
    if (run?.state === "running" && run.refresh?.report === path.basename(dir))
      throw new HttpError(
        409,
        "A capture is still updating this report: wait for its end, or stop it",
      );
    return dir;
  }

  /** Les pages file:// du rapport ont leur propre copie des données. */
  function changed(dir: string, label: string | null): UndoResult {
    if (label)
      try {
        writeReportPages(dir, path.join(path.dirname(cliPath), "viewer"));
      } catch (error) {
        input.onLine?.(`[render-atlas] ✗ file:// pages not updated: ${(error as Error).message}`);
      }
    return { label };
  }

  /** Annule ou refait la dernière action d'un rapport. */
  function undo(body: unknown): UndoResult {
    const { report, action } = (body ?? {}) as Partial<UndoRequest>;
    if (action !== "undo" && action !== "redo") throw new HttpError(400, "action: undo or redo");
    const dir = reportToChange(report);
    return changed(dir, moveStep(dir, action)?.label ?? null);
  }

  /** Retire du rapport des variantes ou des scénarios de ces pages. */
  function remove(body: unknown): UndoResult {
    const { report, pages, variants, scenarios } = (body ?? {}) as Partial<RemoveRequest>;
    let ids: string[];
    try {
      ids = stringList(pages, "pages");
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    checkVariants(variants);
    if (!variants && scenarios !== true)
      throw new HttpError(400, "Nothing to remove: variants or scenarios expected");
    const dir = reportToChange(report);
    return changed(dir, removeShown(dir, { pages: ids, variants, scenarios: scenarios === true }));
  }

  function launch(what: {
    command: string;
    args: string[];
    refresh?: RefreshStatus;
    reportDir?: string;
  }): RunStatus {
    const before = latest();
    const current: Run = {
      id: nextId++,
      state: "running",
      startedAt: new Date().toISOString(),
      command: what.command,
      ...(what.refresh ? { refresh: what.refresh } : {}),
      ...(what.reportDir ? { reportDir: what.reportDir } : {}),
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
      if (current.refresh) {
        // Le rapport est déjà connu.
        const { refresh } = current;
        const updated = UPDATED_LINE.exec(line)?.[1];
        if (updated) refresh.updated = [...(refresh.updated ?? []), updated];
        const images = LIVE_LINE.exec(line)?.[1];
        if (images && current.reportDir)
          refresh.dir = path
            .relative(path.resolve(cwd, current.reportDir), path.resolve(cwd, images.trim()))
            .split(path.sep)
            .join("/");
        if (PAGE_LINE.test(line)) refresh.done = Math.min(refresh.done + 1, refresh.pages.length);
        refresh.error ??= ERROR_LINE.exec(line)?.[1];
        return;
      }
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
    const child = spawn(process.execPath, [cliPath, ...what.args], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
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
          const found = latest();
          if (found && found !== before) current.reportDir = rel(found);
        }
        if (current.refresh) current.refresh.state = current.state;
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
    if (key === "POST /api/refresh") return sendJson(res, 200, startRefresh(await readBody(req)));
    if (key === "POST /api/undo") return sendJson(res, 200, undo(await readBody(req)));
    if (key === "POST /api/remove") return sendJson(res, 200, remove(await readBody(req)));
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
  const currentDir = () =>
    running() && liveDir && existsSync(path.join(liveDir, "atlas-data.js")) ? liveDir : null;
  const reportDir = () => currentDir() ?? latest();
  // Un rafraîchissement n'est pas une capture à suivre en direct : le rapport affiché reste.
  const live = () => running() && !run?.refresh;
  const activity = () => ({ running: running(), refresh: run?.refresh ?? null });
  return { handle, reportDir, live, liveDir: currentDir, info, activity, stop };
}
