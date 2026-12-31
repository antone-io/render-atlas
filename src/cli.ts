#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { captureOptions, readFlags, variantKeys } from "./capture/options.js";
import { refreshReport } from "./capture/refresh.js";
import { runCapture } from "./capture/run.js";
import { loadConfig } from "./config/load-config.js";
import { recoverReport, reportImages } from "./report/read-report.js";
import { writeReportPages } from "./report/write-pages.js";
import { createLauncher } from "./server/launcher.js";
import { findLatestReport, isReport } from "./server/reports.js";
import { startViewServer } from "./server/view-server.js";

const HELP = `render-atlas: full-page screenshots of every route of a local app

Usage
  render-atlas [capture] [options]     capture every route, write summary.json
  render-atlas view [report-dir]       serve the gallery (latest report by default)
  render-atlas report [report-dir]     write the gallery pages again (index.html, canvas.html…)
  render-atlas refresh [report-dir] [page…]
                                       capture again, in the same report, the pages whose code
                                       changed (or these pages: fr/desktop/projects/_slug_)
                                       --variants <list>|all: add these states to the pages
                                       (hover, focus, active, checked, open, popup, tooltip)
  render-atlas ui                      launcher page: pick options, run a capture, open its gallery

Every capture is kept in its own directory: the gallery opens any of them. Ctrl+C during a
capture keeps the pages already captured.

Capture options
  --all                        the whole app: every viewport, interaction states, and the scenarios
                               of the config (same as --viewport all --states --scenarios; a flag
                               wins: --all --viewport mobile). Even wider: --locale all --persona all
  --name <text>                name of this version, added to its directory (80 characters max)
  --only <text>|<route>$[,…]   routes or page paths containing <text> (a URL works), or exactly <route>
  --locale <code>|all          locales from the config (default: the first one)
  --viewport <name>|all        viewports from the config (default: desktop)
  --workers <n>                parallel pages (default: half the cores, max 4)
  --scale 1|2|3                device scale factor (default: 2)
  --states                     capture interaction states (hover, focus, open menus…)
  --states-max <n>             new elements per page (default: 40)
  --states-time <s>            time limit per page in seconds (default: 120)
  --scenarios                  play the scenarios of the config (writes blocked)
  --persona <id>|all           personas (test accounts) of the config, one session each
                               (comma-separated list allowed; default: the first one)
  --config <file>              config file (default: render-atlas.config.mjs)
  --port <n>                   port of the live gallery (default: 4600, next free one if taken)
  --no-serve                   no gallery server (it runs during the capture, then until Ctrl+C)

View and ui options
  --port <n>                   port of the server (default: 4600, ui: next free one if taken)
  --config <file>              config file (ui: passed to each capture)
`;

const log = (line: string) => console.log(line);
const viewerDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "viewer");

/** Dossier du rapport : donné, sinon le dernier de `outDir`. */
async function reportDirFrom(
  flags: Record<string, string>,
  dir: string | undefined,
): Promise<string> {
  let reportDir = dir ? path.resolve(dir) : null;
  if (!reportDir) {
    const config = await loadConfig(process.cwd(), flags.config);
    reportDir = findLatestReport(config.outDir);
    if (!reportDir)
      throw new Error(`No report in ${config.outDir}: run \`render-atlas capture\` first`);
  }
  if (!isReport(reportDir)) throw new Error(`No readable report (summary.json) in ${reportDir}`);
  return reportDir;
}

async function report(flags: Record<string, string>, dir: string | undefined) {
  const reportDir = await reportDirFrom(flags, dir);
  recoverReport(reportDir);
  for (const page of writeReportPages(reportDir, viewerDir)) {
    log(`[render-atlas] ${path.basename(page, ".html").padEnd(9)} ${pathToFileURL(page).href}`);
  }
}

/** Serveur lancé sur `port`, sinon le suivant libre (10 essais). */
async function listenFrom<T>(
  port: number,
  start: (port: number) => Promise<T>,
): Promise<{ port: number; server: T }> {
  for (let p = port; p < port + 10; p++) {
    try {
      return { port: p, server: await start(p) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    }
  }
  throw new Error(`ports ${port}-${port + 9} are taken`);
}

/**
 * Galerie d'un rapport, avec la visionneuse du paquet : `port`, sinon le suivant libre.
 * Versions proposées : les rapports du même dossier parent (`outDir`, ou celui du dossier donné).
 */
async function serve(reportDir: string, port: number, live?: () => boolean): Promise<string> {
  const listening = await listenFrom(port, (p) =>
    startViewServer({ reportDir, outDir: path.dirname(reportDir), viewerDir, port: p, live }),
  );
  return `http://127.0.0.1:${listening.port}/`;
}

const STOP_SIGNALS = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

/**
 * Arrêt propre sur Ctrl+C, `kill` et terminal fermé (SIGHUP). Un second signal est ignoré : il
 * couperait la révocation de la session.
 */
function onStopSignal(stop: () => Promise<void>): void {
  // Terminal fermé : écrire un log échoue, ce qui ne doit pas arrêter le nettoyage.
  for (const stream of [process.stdout, process.stderr]) stream.on("error", () => undefined);
  let stopping = false;
  for (const [signal, code] of Object.entries(STOP_SIGNALS))
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      void stop()
        .catch(() => undefined)
        .finally(() => process.exit(code));
    });
}

/** Lanceur : page `/` de la visionneuse du paquet, captures dans un processus enfant. */
async function ui(flags: Record<string, string>) {
  const cwd = process.cwd();
  const config = await loadConfig(cwd, flags.config);
  if (!existsSync(path.join(viewerDir, "run", "index.html"))) {
    log(`[render-atlas] ✗ launcher page missing in ${viewerDir}: build the package`);
  }
  const launcher = createLauncher({
    config,
    cwd,
    cliPath: fileURLToPath(import.meta.url),
    configArg: flags.config,
    onLine: log,
  });
  const { port, server } = await listenFrom(Number(flags.port ?? 4600), (p) =>
    startViewServer({
      reportDir: launcher.reportDir,
      outDir: config.outDir,
      viewerDir,
      port: p,
      handle: launcher.handle,
      launcher: true,
      live: launcher.live,
      liveDir: launcher.liveDir,
      activity: launcher.activity,
    }),
  );
  const latest = launcher.reportDir();
  log(`[render-atlas] launcher: http://127.0.0.1:${port}/`);
  log(
    `[render-atlas] gallery   http://127.0.0.1:${port}/pages/ (${latest ? path.relative(cwd, latest) || "." : "no report yet"})`,
  );
  log("[render-atlas] Ctrl+C to stop");
  // Capture en cours arrêtée d'abord : elle révoque sa session avant la fin du serveur.
  onStopSignal(async () => {
    log("[render-atlas] stopping…");
    await launcher.stop();
    server.close();
  });
}

async function view(flags: Record<string, string>, dir: string | undefined) {
  const reportDir = await reportDirFrom(flags, dir);
  if (!existsSync(path.join(viewerDir, "index.html")))
    throw new Error(`Viewer is missing in ${viewerDir}: build the package`);
  // Pages file:// d'un rapport fini, remises à jour (ancien paquet). Sans summary.json, une autre
  // capture y écrit peut-être encore : lecture seule.
  if (existsSync(path.join(reportDir, "summary.json"))) {
    try {
      writeReportPages(reportDir, viewerDir);
    } catch (error) {
      log(`[render-atlas] ✗ file:// pages not updated: ${(error as Error).message}`);
    }
  }
  const url = await serve(reportDir, Number(flags.port ?? 4600));
  log(`[render-atlas] gallery: ${url} (${path.relative(process.cwd(), reportDir) || "."})`);
  log(`[render-atlas] canvas:  ${url}canvas/`);
  log("[render-atlas] Ctrl+C to stop");
}

/** Refait des pages d'un rapport, à leur place. Sans page donnée : celles dont le code a changé. */
async function refresh(flags: Record<string, string>, [dir, ...pages]: string[]) {
  const target = await reportDirFrom(flags, dir);
  const config = await loadConfig(process.cwd(), flags.config);
  let cleanup: (() => Promise<void>) | null = null;
  let stopping = false;
  onStopSignal(async () => {
    stopping = true;
    log("[render-atlas] stopping…");
    await cleanup?.();
  });
  const done = await refreshReport({
    config,
    target,
    pages,
    flags,
    ...(flags.variants === undefined ? {} : { variants: variantKeys(flags.variants) }),
    log,
    onCleanup: (fn) => (cleanup = fn),
    ...(existsSync(path.join(viewerDir, "index.html")) ? { viewerDir } : {}),
  }).catch((error: unknown) => {
    if (stopping) return null;
    throw error;
  });
  if (!done) return;
  const { refreshed, kept } = done;
  log(`\n[render-atlas] ${refreshed.length} refreshed, ${kept.length} not refreshed`);
  log(`[render-atlas] report: ${target}`);
  if (!stopping) process.exitCode = kept.length ? 1 : 0;
}

async function capture(flags: Record<string, string>) {
  if (flags.variants !== undefined) throw new Error("--variants: only with render-atlas refresh");
  const config = await loadConfig(process.cwd(), flags.config);
  const options = captureOptions(flags, config);
  let cleanup: (() => Promise<void>) | null = null;
  let live = true;
  let stopping = false;
  onStopSignal(async () => {
    stopping = true;
    if (live) log("[render-atlas] stopping…");
    await cleanup?.();
  });
  // Galerie servie dès les premières pages écrites, puis jusqu'à Ctrl+C (sauf --no-serve).
  let served: string | null = null;
  const onLive = flags["no-serve"]
    ? undefined
    : async (outDir: string) => {
        try {
          served = await serve(outDir, Number(flags.port ?? 4600), () => live);
          log(`[render-atlas] gallery   ${served} (live) · canvas: ${served}canvas/`);
        } catch (error) {
          log(`[render-atlas] ✗ gallery server not started: ${(error as Error).message}`);
        }
      };
  const run = await runCapture(
    config,
    options,
    log,
    (fn) => (cleanup = fn),
    viewerDir,
    onLive,
  ).catch((error: unknown) => {
    // Arrêt demandé : l'erreur en vient, et la fin du nettoyage quitte le processus.
    if (stopping) return null;
    throw error;
  });
  live = false;
  if (!run || stopping) return;
  const { summary, outDir, pages } = run;
  const { counts } = summary;
  log(
    `\n[render-atlas] ${counts.ok} ok, ${counts.failed} failed, ${counts.loading} loading, ${counts.skipped} skipped, ${Math.round(summary.durationMs / 1000)} s`,
  );
  for (const r of summary.results) {
    if (r.loading)
      log(
        `  … ${r.locale} ${r.viewport} ${r.routeKey}: ${r.warnings?.[0] ?? "loading still visible"}`,
      );
    else if (!r.ok)
      log(`  ✗ ${r.locale} ${r.viewport} ${r.routeKey}: ${r.error ?? `HTTP ${r.status}`}`);
  }
  for (const s of summary.skipped) log(`  – ${s.route}: ${s.reason}`);
  log(`[render-atlas] images: ${reportImages(outDir, summary.results)}`);
  log(`[render-atlas] report: ${outDir}`);
  for (const page of pages)
    log(`[render-atlas] ${path.basename(page, ".html").padEnd(9)} ${pathToFileURL(page).href}`);
  process.exitCode = counts.failed || counts.loading ? 1 : 0;
  if (served) log(`[render-atlas] gallery   ${served} · canvas: ${served}canvas/ · Ctrl+C to stop`);
}

async function main() {
  const [first, ...others] = process.argv.slice(2);
  const command = first && !first.startsWith("-") ? first : "capture";
  const argv = command === first ? others : process.argv.slice(2);
  const { flags, rest } = readFlags(argv);
  if (flags.help || command === "help") return log(HELP);
  if (command === "view") return view(flags, rest[0]);
  if (command === "report") return report(flags, rest[0]);
  if (command === "refresh") return refresh(flags, rest);
  if (command === "ui") return ui(flags);
  if (command === "capture") return capture(flags);
  throw new Error(`Unknown command: ${command}\n\n${HELP}`);
}

main().catch((error: Error) => {
  console.error(`[render-atlas] ✗ ${error.message}`);
  process.exit(1);
});
