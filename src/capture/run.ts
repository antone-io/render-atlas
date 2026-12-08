import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Browser, BrowserContext } from "playwright";

import type { ResolvedConfig } from "../config/load-config.js";
import type { SampleData, Session } from "../config/types.js";
import type { PageResult, Summary } from "../report/types.js";
import { assertLocalUrl } from "../utils/local-url.js";
import { stamp } from "../utils/stamp.js";
import { writeAtlasData, writeReportPages, type LiveData } from "../report/write-pages.js";
import { launchBrowser, makeContext } from "./browser.js";
import { buildJobs, type Job } from "./jobs.js";
import type { CaptureOptions } from "./options.js";
import { capturePage, type PageSettings } from "./page.js";
import { captureScenarios, peekScenarios, writeScenariosJson } from "./scenarios.js";
import { captureStates, writeStatesJson } from "./states.js";
import { peekStates } from "./states/store.js";

export type Logger = (line: string) => void;

const firstLine = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0]!;

/** Bilan court des états et scénarios, ajouté à la ligne de log. */
function extraNotes(result: PageResult): string {
  const st = result.states;
  const sc = result.scenarios;
  let notes = "";
  if (st)
    notes +=
      "error" in st
        ? ` [states: ✗ ${st.error}]`
        : ` [states: ${st.captured} new, ${st.duplicates} seen${st.truncated ? ", limit reached" : ""}, ${(st.ms / 1000).toFixed(1)} s]`;
  if (sc)
    notes +=
      "error" in sc
        ? ` [scenarios: ✗ ${sc.error}]`
        : ` [scenarios: ${sc.ok}/${sc.scenarios} ok, ${sc.captures} captures${sc.blocked ? `, ${sc.blocked} writes blocked` : ""}, ${(sc.ms / 1000).toFixed(1)} s]`;
  return notes;
}

function mark(result: PageResult): string {
  if (result.loading) return "…";
  if (!result.ok) return "✗";
  return result.warnings?.length ? "!" : "✓";
}

async function runJobs(input: {
  browser: Browser;
  jobs: Job[];
  workers: number;
  config: ResolvedConfig;
  options: CaptureOptions;
  session: Session | null;
  data: SampleData;
  outDir: string;
  log: Logger;
  onResult?: (result: PageResult) => void;
}): Promise<PageResult[]> {
  const { browser, jobs, config, options, session, data, outDir, log, onResult } = input;
  const settingsFor = (job: Job): PageSettings => ({
    loadingSelector: config.loading.join(", "),
    requests: config.requests,
    ignoreLoaders: config.demoLoaders.some((prefix) => job.route.startsWith(prefix)),
    scale: options.scale,
    afterCapture:
      options.states || options.scenarios
        ? async (page, job, reload) => {
            // Redirigée vers une autre route de la liste (`/settings` → `/settings/general`) : ses
            // états sont pris sur cette route, à sa place dans le canevas.
            const landed = page.url().split("?")[0];
            const elsewhere =
              landed !== job.url &&
              jobs.some(
                (j) =>
                  j !== job &&
                  j.url === landed &&
                  j.locale === job.locale &&
                  j.viewport === job.viewport,
              );
            const states =
              options.states && !elsewhere
                ? await captureStates(page, job, outDir, {
                    ...options.states,
                    reload,
                    ignore: config.ignore,
                    componentAttribute: config.componentAttribute,
                    allowWrites: config.allowWrites,
                    frames: config.statesFrames,
                  }).catch((error: unknown) => ({ error: firstLine(error) }))
                : null;
            const scenarios = options.scenarios
              ? await captureScenarios(page, job, outDir, { config, reload }).catch(
                  (error: unknown) => ({ error: firstLine(error) }),
                )
              : null;
            return { states, scenarios };
          }
        : undefined,
  });
  // Un contexte par écran et par type de page (avec ou sans session), partagé par les workers.
  const contexts = new Map<string, Promise<BrowserContext>>();
  const contextFor = (job: Job) => {
    const key = `${job.viewport}|${job.guest}`;
    if (!contexts.has(key)) {
      const auth =
        job.guest || !config.auth ? null : config.auth(session, data, { baseUrl: config.baseUrl });
      contexts.set(
        key,
        makeContext(browser, {
          baseUrl: config.baseUrl,
          viewport: config.viewports[job.viewport]!,
          scale: options.scale,
          auth,
          ignore: config.ignore,
        }),
      );
    }
    return contexts.get(key)!;
  };
  const results: PageResult[] = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++]!;
      const result = await capturePage(await contextFor(job), job, outDir, settingsFor(job));
      results.push(result);
      onResult?.(result);
      const notes = (result.error ?? result.warnings?.join(", ") ?? "") + extraNotes(result);
      log(
        `[${results.length}/${jobs.length}] ${mark(result)} ${job.locale} ${job.viewport} ${job.routeKey} (${(result.ms / 1000).toFixed(1)} s) ${notes}`,
      );
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(input.workers, jobs.length) }, worker));
  } finally {
    for (const context of contexts.values()) await (await context).close().catch(() => undefined);
  }
  return results;
}

/** Dev server saturé (compilation à la demande) : page à reprendre. */
const needsRetry = (r: PageResult) =>
  !r.ok || Boolean(r.warnings?.some((w) => w === "empty page" || w.startsWith("JS error")));

/** Intervalle d'écriture de `atlas-data.js` pendant la capture (galerie en direct). */
const LIVE_MS = 1000;

const resultKey = (r: PageResult) => `${r.locale}|${r.viewport}|${r.url}`;

export type CaptureRun = { summary: Summary; outDir: string; pages: string[] };

/**
 * Lance toutes les captures et écrit `summary.json`. `onCleanup` reçoit tout de suite la
 * fonction de nettoyage, pour un arrêt propre pendant la capture.
 */
export async function runCapture(
  config: ResolvedConfig,
  options: CaptureOptions,
  log: Logger,
  onCleanup?: (cleanup: () => Promise<void>) => void,
  viewerDir?: string,
  onLive?: (outDir: string) => Promise<void>,
): Promise<CaptureRun> {
  assertLocalUrl(config.baseUrl, config.allowedHosts);
  const startedAt = new Date();
  const outDir = path.join(config.outDir, stamp(startedAt));
  let session: Session | null = null;
  let browser: Browser | null = null;
  const cleanup = async () => {
    if (browser) await browser.close().catch(() => undefined);
    browser = null;
    if (session && config.session?.revoke) {
      const revoked = await config.session.revoke(session).catch(() => false);
      log(revoked ? "[render-atlas] session revoked" : "[render-atlas] ⚠ session not revoked");
    }
    session = null;
  };
  let liveTimer: ReturnType<typeof setInterval> | null = null;
  const stopLive = () => {
    if (liveTimer) clearInterval(liveTimer);
    liveTimer = null;
  };
  onCleanup?.(cleanup);
  try {
    if (config.session) {
      log("[render-atlas] creating session…");
      session = await config.session.create();
    }
    const data = (await config.data?.(session)) ?? {};
    const routes =
      typeof config.routes === "function"
        ? await config.routes({ root: config.root })
        : config.routes;
    const { jobs, skipped } = await buildJobs({ config, options, routes, data, session });
    if (!jobs.length && options.only)
      log(`[render-atlas] ⚠ no page matches --only "${options.only}" (route like /projects/[slug], or a page path)`);
    log(
      `[render-atlas] ${jobs.length} captures, ${options.workers} workers → ${path.relative(process.cwd(), outDir)}`,
    );
    const makeSummary = (list: PageResult[]): Summary => {
      const results = [...list].sort(
        (a, b) =>
          a.routeKey.localeCompare(b.routeKey) ||
          a.locale.localeCompare(b.locale) ||
          a.viewport.localeCompare(b.viewport),
      );
      const loading = results.filter((r) => r.loading).length;
      const failed = results.filter((r) => !r.ok && !r.loading).length;
      return {
        version: 1,
        startedAt: startedAt.toISOString(),
        baseUrl: config.baseUrl,
        options: { ...options, states: Boolean(options.states), scenarios: options.scenarios },
        durationMs: Date.now() - startedAt.getTime(),
        counts: { ok: results.length - failed - loading, failed, loading, skipped: skipped.length },
        results,
        skipped,
        order: [...new Set(jobs.map((job) => job.routeKey))],
      };
    };
    // Galerie en direct : pages écrites tout de suite, `atlas-data.js` réécrit chaque seconde.
    const done = new Map<string, PageResult>();
    const liveData = (): LiveData => ({
      "summary.json": makeSummary([...done.values()]),
      ...(options.states ? { "states.json": peekStates(outDir) } : {}),
      ...(options.scenarios ? { "scenarios.json": peekScenarios() } : {}),
    });
    if (viewerDir) {
      try {
        mkdirSync(outDir, { recursive: true });
        for (const page of writeReportPages(outDir, viewerDir, liveData())) {
          log(
            `[render-atlas] ${path.basename(page, ".html").padEnd(9)} ${pathToFileURL(page).href} (live)`,
          );
        }
        await onLive?.(outDir);
        liveTimer = setInterval(() => {
          try {
            writeAtlasData(outDir, liveData(), true);
          } catch {
            // Prochaine écriture dans une seconde.
          }
        }, LIVE_MS);
      } catch (error) {
        log(`[render-atlas] ✗ live gallery not written: ${firstLine(error)}`);
      }
    }
    browser = await launchBrowser();
    const common = {
      browser,
      config,
      options,
      session,
      data,
      outDir,
      log,
      onResult: (r: PageResult) => done.set(resultKey(r), r),
    };
    let results = await runJobs({ ...common, jobs, workers: options.workers });
    const retry = results.filter(needsRetry);
    if (retry.length) {
      log(`[render-atlas] retrying ${retry.length} page(s) with 1 worker`);
      const retryJobs = jobs.filter((job) =>
        retry.some((r) => r.url === job.url && r.viewport === job.viewport),
      );
      const again = await runJobs({ ...common, jobs: retryJobs, workers: 1 });
      const retried = new Set(retry);
      results = [...results.filter((r) => !retried.has(r)), ...again];
    }
    stopLive();
    const summary = makeSummary(results);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
    if (options.states) {
      try {
        writeStatesJson(outDir);
        log("[render-atlas] states.json written");
      } catch (error) {
        log(`[render-atlas] ✗ states.json not written: ${firstLine(error)}`);
      }
    }
    if (options.scenarios) {
      try {
        writeScenariosJson(outDir);
        log("[render-atlas] scenarios.json written");
      } catch (error) {
        log(`[render-atlas] ✗ scenarios.json not written: ${firstLine(error)}`);
      }
    }
    let pages: string[] = [];
    if (viewerDir) {
      try {
        pages = writeReportPages(outDir, viewerDir);
      } catch (error) {
        log(`[render-atlas] ✗ gallery not written: ${firstLine(error)}`);
      }
    }
    return { summary, outDir, pages };
  } finally {
    stopLive();
    await cleanup();
  }
}
