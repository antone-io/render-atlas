#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { captureOptions, readFlags } from "./capture/options.js";
import { runCapture } from "./capture/run.js";
import { loadConfig } from "./config/load-config.js";
import { writeReportPages } from "./report/write-pages.js";
import { createLauncher } from "./server/launcher.js";
import { findLatestReport, startViewServer } from "./server/view-server.js";

const HELP = `render-atlas: full-page screenshots of every route of a local app

Usage
  render-atlas [capture] [options]     capture every route, write summary.json
  render-atlas view [report-dir]       serve the gallery (latest report by default)
  render-atlas report [report-dir]     write the gallery pages again (index.html, canvas.html…)
  render-atlas ui                      launcher page: pick options, run a capture, open its gallery

Capture options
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
  if (!existsSync(path.join(reportDir, "summary.json")))
    throw new Error(`No summary.json in ${reportDir}`);
  return reportDir;
}

async function report(flags: Record<string, string>, dir: string | undefined) {
  const reportDir = await reportDirFrom(flags, dir);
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

/** Serveur de la galerie d'un rapport : `port`, sinon le suivant libre. */
async function serve(reportDir: string, port: number): Promise<number> {
  return (
    await listenFrom(port, (p) => startViewServer({ reportDir, viewerDir: reportDir, port: p }))
  ).port;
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
      viewerDir,
      port: p,
      handle: launcher.handle,
      launcher: true,
      live: launcher.live,
    }),
  );
  const latest = launcher.reportDir();
  log(`[render-atlas] launcher: http://127.0.0.1:${port}/`);
  log(
    `[render-atlas] gallery   http://127.0.0.1:${port}/pages/ (${latest ? path.relative(cwd, latest) || "." : "no report yet"})`,
  );
  log("[render-atlas] Ctrl+C to stop");
  // Capture en cours arrêtée d'abord : elle révoque sa session avant la fin du serveur.
  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    log("[render-atlas] stopping…");
    void launcher.stop().finally(() => {
      server.close();
      process.exit(130);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

async function view(flags: Record<string, string>, dir: string | undefined) {
  const reportDir = await reportDirFrom(flags, dir);
  // Rapport d'avant les pages HTML, ou paquet mis à jour : pages réécrites.
  writeReportPages(reportDir, viewerDir);
  const port = await serve(reportDir, Number(flags.port ?? 4600));
  log(
    `[render-atlas] gallery: http://127.0.0.1:${port}/ (${path.relative(process.cwd(), reportDir) || "."})`,
  );
  log("[render-atlas] Ctrl+C to stop");
}

async function capture(flags: Record<string, string>) {
  const config = await loadConfig(process.cwd(), flags.config);
  const options = captureOptions(flags, config);
  let cleanup: (() => Promise<void>) | null = null;
  process.once("SIGINT", () => {
    void (cleanup?.() ?? Promise.resolve()).finally(() => process.exit(130));
  });
  // Galerie servie dès les premières pages écrites, puis jusqu'à Ctrl+C (sauf --no-serve).
  let served: string | null = null;
  const onLive = flags["no-serve"]
    ? undefined
    : async (outDir: string) => {
        try {
          const port = await serve(outDir, Number(flags.port ?? 4600));
          served = `http://127.0.0.1:${port}/`;
          log(`[render-atlas] gallery   ${served} (live) · canvas: ${served}canvas.html`);
        } catch (error) {
          log(`[render-atlas] ✗ gallery server not started: ${(error as Error).message}`);
        }
      };
  const { summary, outDir, pages } = await runCapture(
    config,
    options,
    log,
    (fn) => (cleanup = fn),
    viewerDir,
    onLive,
  );
  const { counts } = summary;
  log(
    `\n[render-atlas] ${counts.ok} ok, ${counts.failed} failed, ${counts.loading} loading, ${counts.skipped} skipped, ${Math.round(summary.durationMs / 1000)} s`,
  );
  for (const r of summary.results) {
    if (r.loading) log(`  … ${r.locale} ${r.viewport} ${r.routeKey}: loading still visible`);
    else if (!r.ok)
      log(`  ✗ ${r.locale} ${r.viewport} ${r.routeKey}: ${r.error ?? `HTTP ${r.status}`}`);
  }
  for (const s of summary.skipped) log(`  – ${s.route}: ${s.reason}`);
  log(`[render-atlas] report: ${outDir}`);
  for (const page of pages)
    log(`[render-atlas] ${path.basename(page, ".html").padEnd(9)} ${pathToFileURL(page).href}`);
  process.exitCode = counts.failed || counts.loading ? 1 : 0;
  if (served) log(`[render-atlas] gallery   ${served} · Ctrl+C to stop`);
}

async function main() {
  const [first, ...others] = process.argv.slice(2);
  const command = first && !first.startsWith("-") ? first : "capture";
  const argv = command === first ? others : process.argv.slice(2);
  const { flags, rest } = readFlags(argv);
  if (flags.help || command === "help") return log(HELP);
  if (command === "view") return view(flags, rest[0]);
  if (command === "report") return report(flags, rest[0]);
  if (command === "ui") return ui(flags);
  if (command === "capture") return capture(flags);
  throw new Error(`Unknown command: ${command}\n\n${HELP}`);
}

main().catch((error: Error) => {
  console.error(`[render-atlas] ✗ ${error.message}`);
  process.exit(1);
});
