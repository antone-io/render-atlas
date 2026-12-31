import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Browser, BrowserContext } from "playwright";

import type { ResolvedConfig } from "../config/load-config.js";
import { matchesRoutePattern, screenshotFor } from "../config/screenshot.js";
import type { Persona, SampleData, Session } from "../config/types.js";
import { pageId, type PageSources } from "../report/sources-types.js";
import type { ScenariosReport } from "../report/scenarios-types.js";
import type { StatesItem, StatesJson } from "../report/states-types.js";
import type { PageResult, SkippedRoute, Summary } from "../report/types.js";
import {
  createFingerprint,
  findAppDir,
  toSourcesJson,
  type Fingerprint,
} from "../sources/fingerprint.js";
import { SOURCES_FILE } from "../sources/stale.js";
import { assertLocalUrl } from "../utils/local-url.js";
import { createReportDir } from "../utils/stamp.js";
import { writeJson } from "../report/read-report.js";
import { writeAtlasData, writeReportPages, type LiveData } from "../report/write-pages.js";
import { launchBrowser, makeContext } from "./browser.js";
import { buildJobs, type Job } from "./jobs.js";
import type { CaptureOptions } from "./options.js";
import { mockLayer, type PageMocks } from "./mocks/install.js";
import { capturePage, type PageSettings } from "./page.js";
import { captureScenarios, peekScenarios, writeScenariosJson } from "./scenarios.js";
import { captureStates, hasToggles, writeStatesJson } from "./states.js";
import { peekStates, seedStates } from "./states/store.js";

export type Logger = (line: string) => void;

/** Pages choisies d'un rapport existant (`render-atlas refresh`), à la place de la liste des routes. */
export type Selection = {
  jobs: Job[];
  /** Toutes les pages du rapport : une page redirigée vers une autre ne prend pas ses états. */
  known: Array<Pick<Job, "route" | "url" | "locale" | "viewport">>;
  /** Prend aussi les états d'une page redirigée vers une autre page du rapport. */
  statesAnywhere?: boolean;
  /** États pris sur les autres pages : déjà vus, donc pas capturés de nouveau. */
  states: StatesItem[];
  /**
   * Pages finies depuis le début, au plus une fois par seconde : le rapport les reçoit sans attendre
   * la fin. Une page à reprendre n'y est pas encore.
   */
  onPages?: (outDir: string, data: LiveData) => void;
  /** États pris depuis le début, une fois par seconde, pages en cours comprises. */
  onStates?: (outDir: string, states: StatesJson) => void;
  /** Scénarios joués depuis le début, une fois par seconde, étapes de ceux en cours comprises. */
  onScenarios?: (outDir: string, scenarios: ScenariosReport) => void;
};

/** Page de la liste où cette page a été redirigée (`/settings` → `/settings/general`). */
const landedOn = (url: string, job: Job, known: Selection["known"]) => {
  const landed = url.split("?")[0];
  if (landed === job.url) return undefined;
  return known.find(
    (j) => j.url === landed && j.locale === job.locale && j.viewport === job.viewport,
  );
};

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
  persona?: Persona;
  outDir: string;
  log: Logger;
  /** Pages du rapport, si `jobs` n'en est qu'une partie. */
  known?: Selection["known"];
  statesAnywhere?: boolean;
  fingerprint: Fingerprint;
  onResult: (result: PageResult, sources: PageSources | null) => void;
  /** Capture arrêtée : plus de page suivante, et les pages coupées ne sont pas des échecs. */
  stopped: () => boolean;
}): Promise<PageResult[]> {
  const { browser, jobs, config, options, session, data, persona, outDir, log, onResult, stopped } =
    input;
  const known = input.known ?? jobs;
  const who = (job: Job) => (job.persona ? `${job.persona} ` : "");
  // Ligne de progression d'une page : le log avance pendant les longues pages (`--states`).
  const progressFor = (job: Job) => (message: string) =>
    log(`  ↳ ${who(job)}${job.locale} ${job.viewport} ${job.routeKey}: ${message}`);
  // Bilan neuf à chaque essai de la page.
  const mocksFor = (job: Job): PageMocks => ({
    layer: mockLayer(config.mocks[job.route]),
    data,
    allowedHosts: config.allowedHosts,
  });
  const settingsFor = (job: Job, mocks = mocksFor(job)): PageSettings => ({
    mocks,
    progress: progressFor(job),
    loadingSelector: config.loading.join(", "),
    requests: config.requests,
    ignoreErrors: config.ignoreErrors,
    ignoreLoaders: config.demoLoaders.some((prefix) => job.route.startsWith(prefix)),
    scale: options.scale,
    screenshot: screenshotFor(job.route, config),
    hasToggles: (page) => hasToggles(page, config),
    afterCapture:
      options.states || options.scenarios
        ? async (page, job, reload) => {
            // Redirigée vers une autre route de la liste : ses états sont pris sur cette route, à sa
            // place dans le canevas.
            const elsewhere = !input.statesAnywhere && landedOn(page.url(), job, known);
            const states =
              options.states && !elsewhere
                ? await captureStates(page, job, outDir, {
                    ...options.states,
                    also: options.states.also?.[pageId(job)],
                    reload,
                    ignore: config.ignore,
                    componentAttribute: config.componentAttribute,
                    allowWrites: config.allowWrites,
                    mocks,
                    frames: config.statesFrames,
                    progress: progressFor(job),
                  }).catch((error: unknown) => ({ error: firstLine(error) }))
                : null;
            const scenarios = options.scenarios
              ? await captureScenarios(page, job, outDir, {
                  config,
                  reload,
                  mocks,
                  progress: progressFor(job),
                }).catch((error: unknown) => ({ error: firstLine(error) }))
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
        job.guest || !config.auth
          ? null
          : config.auth(session, data, {
              baseUrl: config.baseUrl,
              ...(persona ? { persona } : {}),
            });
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
    while (next < jobs.length && !stopped()) {
      const job = jobs[next++]!;
      // Avant l'ouverture : un fichier changé pendant la capture rend l'image obsolète.
      const code = input.fingerprint(job);
      const opened = Date.now();
      let modules: ReadonlySet<string> | null = null;
      const result = await capturePage(await contextFor(job), job, outDir, {
        ...settingsFor(job),
        onModules: (files) => (modules = files),
      });
      if (stopped()) return;
      results.push(result);
      // Redirigée : l'image montre l'autre page, donc le code des deux compte.
      const shown = result.finalUrl ? landedOn(result.finalUrl, job, known) : undefined;
      const other = shown && input.fingerprint({ ...job, route: shown.route }, opened);
      onResult(result, code?.loaded(modules, other) ?? null);
      const notes = (result.error ?? result.warnings?.join(", ") ?? "") + extraNotes(result);
      log(
        `[${results.length}/${jobs.length}] ${mark(result)} ${who(job)}${job.locale} ${job.viewport} ${job.routeKey} (${(result.ms / 1000).toFixed(1)} s) ${notes}`,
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

/** Attente de la fermeture du navigateur à l'arrêt : le lanceur tue la capture après 10 s. */
const CLOSE_MS = 4000;

const resultKey = (r: PageResult) => `${r.persona ?? ""}|${r.locale}|${r.viewport}|${r.url}`;

export type CaptureRun = { summary: Summary; outDir: string; pages: string[] };

/**
 * Lance toutes les captures et écrit `summary.json`. `onCleanup` reçoit tout de suite la
 * fonction d'arrêt : elle écrit le rapport partiel (`interrupted`), ferme le navigateur et révoque
 * la session. Après elle, `runCapture` rend ce rapport partiel. Sur une erreur, il est écrit aussi.
 *
 * Personas (`--persona`) : une à la suite de l'autre, chacune avec sa session, créée avant ses
 * captures et révoquée après. Un seul navigateur, un seul rapport (fichiers sous `<persona>/`).
 *
 * `selection` : seulement ces pages, sans lire les routes (`refreshReport`).
 */
export async function runCapture(
  config: ResolvedConfig,
  options: CaptureOptions,
  log: Logger,
  onCleanup?: (cleanup: () => Promise<void>) => void,
  viewerDir?: string,
  onLive?: (outDir: string) => Promise<void>,
  selection?: Selection,
): Promise<CaptureRun> {
  assertLocalUrl(config.baseUrl, config.allowedHosts);
  const startedAt = new Date();
  // Créé avec la première liste de captures : une session refusée ne laisse pas de dossier vide.
  let outDir = "";
  // Sans `personas` : un seul tour, sans persona (comportement d'avant).
  const personas: Array<Persona | undefined> = options.personas.length
    ? options.personas.map((id) => {
        const found = config.personas.find((p) => p.id === id);
        if (!found) throw new Error(`--persona: unknown persona "${id}"`);
        return found;
      })
    : [undefined];
  let session: Session | null = null;
  let owner: Persona | undefined;
  let browser: Browser | null = null;
  let stopped = false;
  // Création ou révocation en cours : un arrêt au même moment attend sa fin.
  let sessionWork: Promise<unknown> = Promise.resolve();
  const revokeNow = async (current: Session, persona: Persona | undefined) => {
    if (!config.session?.revoke) return;
    const revoked = await config.session.revoke(current).catch(() => false);
    const who = persona ? ` (${persona.id})` : "";
    log(
      revoked
        ? `[render-atlas] session revoked${who}`
        : `[render-atlas] ⚠ session not revoked${who}`,
    );
  };
  const revoke = (current: Session, persona: Persona | undefined) =>
    (sessionWork = revokeNow(current, persona));
  const openSession = async (persona: Persona | undefined) => {
    const created = await config.session!.create(persona);
    // Arrêt pendant la création : cette session ne servira pas.
    if (stopped) return revokeNow(created, persona);
    session = created;
    owner = persona;
  };
  const closeBrowser = async () => {
    const current = browser;
    browser = null;
    if (!current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, CLOSE_MS)));
    await Promise.race([current.close().catch(() => undefined), timeout]);
    clearTimeout(timer);
  };
  const closeSession = async () => {
    await sessionWork.catch(() => undefined);
    const current = session;
    session = null;
    if (current) await revoke(current, owner);
  };
  /** Écrit le rapport avec les captures déjà faites. Connue dès la première liste de captures. */
  let write: ((interrupted: boolean) => CaptureRun) | null = null;
  let written: CaptureRun | null = null;
  let closing: Promise<void> | null = null;
  // Un seul nettoyage : un second appel attend le premier. En même temps, pour tenir dans le délai
  // du lanceur : une révocation lente n'attend pas le navigateur.
  const cleanup = () =>
    (closing ??= Promise.all([closeBrowser(), closeSession()]).then(() => undefined));
  const interrupt = () => {
    if (written || !write) return;
    try {
      written = write(true);
    } catch (error) {
      log(`[render-atlas] ✗ interrupted report not written: ${firstLine(error)}`);
    }
  };
  /** Arrêt (Ctrl+C) : aucune page ni persona suivante. Rapport écrit avant tout ce qui attend. */
  const stop = () => {
    stopped = true;
    interrupt();
    return cleanup();
  };
  let liveTimer: ReturnType<typeof setInterval> | null = null;
  const stopLive = () => {
    if (liveTimer) clearInterval(liveTimer);
    liveTimer = null;
  };
  onCleanup?.(stop);
  try {
    const routes = selection
      ? []
      : typeof config.routes === "function"
        ? await config.routes({ root: config.root })
        : config.routes;
    // Faute de frappe dans la config : le réglage ne s'appliquerait à rien, sans bruit.
    if (!selection) {
      for (const pattern of Object.keys(config.screenshotRoutes))
        if (!routes.some((r) => matchesRoutePattern(pattern, r.path)))
          log(`[render-atlas] ⚠ screenshotRoutes["${pattern}"] matches no route`);
      for (const route of Object.keys(config.mocks))
        if (!routes.some((r) => r.path === route))
          log(`[render-atlas] ⚠ mocks["${route}"] matches no route`);
    }
    for (const name of (config.sources && config.sources.include) || [])
      if (!existsSync(path.resolve(config.root, name)))
        log(`[render-atlas] ⚠ sources.include: "${name}" not found`);
    const appDir = findAppDir(config);
    const fingerprint = createFingerprint(config);
    const allJobs: Job[] = [];
    const allSkipped: SkippedRoute[] = [];
    /** Session, données et captures d'une persona. Pages invité : avec la première seulement. */
    const prepare = async (persona: Persona | undefined, first: boolean) => {
      if (stopped) throw new Error("capture stopped");
      if (config.session) {
        log(`[render-atlas] creating session${persona ? ` (${persona.id})` : ""}…`);
        await (sessionWork = openSession(persona));
        if (stopped) throw new Error("capture stopped");
      }
      const data = (await config.data?.(session, persona)) ?? {};
      const built = selection
        ? { jobs: selection.jobs.filter((job) => job.persona === persona?.id), skipped: [] }
        : await buildJobs({ config, options, routes, data, session, persona });
      if (stopped) throw new Error("capture stopped");
      if (!outDir) {
        outDir = createReportDir(config.outDir, startedAt, options.name);
        if (selection && options.states) seedStates(outDir, selection.states);
      }
      const jobs = first || selection ? built.jobs : built.jobs.filter((job) => !job.guest);
      allJobs.push(...jobs);
      for (const s of built.skipped)
        if (!allSkipped.some((k) => k.route === s.route && k.reason === s.reason))
          allSkipped.push(s);
      if (!jobs.length && options.only && first)
        log(
          `[render-atlas] ⚠ no page matches --only "${options.only}" (route like /projects/[slug], or a page path)`,
        );
      log(
        `[render-atlas] ${jobs.length} captures${persona ? ` (${persona.id})` : ""}, ${options.workers} workers → ${path.relative(process.cwd(), outDir)}`,
      );
      return { persona, data, jobs };
    };
    let current = await prepare(personas[0], true);
    const { personas: picked, name, ...rest } = options;
    // Une entrée par page : une page reprise remplace son premier résultat, sauf si la reprise n'a
    // pas d'image et que le premier en avait une (elle est toujours sur le disque).
    const done = new Map<string, PageResult>();
    const sources = new Map<string, PageSources>();
    let newSources = false;
    const keep = (r: PageResult, from: PageSources | null) => {
      const key = resultKey(r);
      if (!r.file && done.get(key)?.file) return;
      done.set(key, r);
      if (r.file && from) {
        sources.set(pageId(r), from);
        newSources = true;
      }
    };
    const makeSummary = (interrupted = false, wanted = (_: PageResult) => true): Summary => {
      const results = [...done.values()]
        .filter(wanted)
        .sort(
          (a, b) =>
            a.routeKey.localeCompare(b.routeKey) ||
            (a.persona ?? "").localeCompare(b.persona ?? "") ||
            a.locale.localeCompare(b.locale) ||
            a.viewport.localeCompare(b.viewport),
        );
      const loading = results.filter((r) => r.loading).length;
      const failed = results.filter((r) => !r.ok && !r.loading).length;
      return {
        version: 1,
        ...(name ? { name } : {}),
        ...(interrupted ? { interrupted } : {}),
        startedAt: startedAt.toISOString(),
        baseUrl: config.baseUrl,
        options: {
          ...rest,
          states: Boolean(options.states),
          ...(options.states
            ? { statesMax: options.states.max, statesTime: options.states.timeoutMs / 1000 }
            : {}),
          scenarios: options.scenarios,
          ...(picked.length ? { personas: picked } : {}),
        },
        ...(picked.length
          ? { personas: personas.map((p) => ({ id: p!.id, label: p!.label ?? p!.id })) }
          : {}),
        durationMs: Date.now() - startedAt.getTime(),
        counts: {
          ok: results.length - failed - loading,
          failed,
          loading,
          skipped: allSkipped.length,
        },
        results,
        skipped: allSkipped,
        order: [...new Set(allJobs.map((job) => job.routeKey))],
      };
    };
    // Galerie en direct : pages écrites tout de suite, `atlas-data.js` réécrit chaque seconde.
    const liveData = (wanted?: (r: PageResult) => boolean): LiveData => ({
      "summary.json": makeSummary(false, wanted),
      ...(options.states ? { "states.json": peekStates(outDir) } : {}),
      ...(options.scenarios ? { "scenarios.json": peekScenarios(outDir) } : {}),
    });
    const sourcesJson = () =>
      appDir && sources.size
        ? toSourcesJson(sources, {
            root: path.relative(outDir, config.root),
            appDir: path.relative(config.root, appDir),
          })
        : null;
    write = (interrupted) => {
      stopLive();
      const summary = makeSummary(interrupted);
      // Rien de capturé : pas de rapport. La page file:// ouverte cesse seulement de se relire.
      if (interrupted && !done.size) {
        if (viewerDir) writeAtlasData(outDir, liveData(), false);
        log("[render-atlas] stopped before the first capture: no report");
        return { summary, outDir, pages: [] };
      }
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
      // Sans lui, l'état des images est inconnu : le rapport reste bon.
      try {
        const json = sourcesJson();
        if (json) writeJson(path.join(outDir, SOURCES_FILE), json, false);
      } catch (error) {
        log(`[render-atlas] ✗ ${SOURCES_FILE} not written: ${firstLine(error)}`);
      }
      // En dernier : sa présence dit que le rapport est complet.
      writeJson(path.join(outDir, "summary.json"), summary);
      if (interrupted)
        log(
          `[render-atlas] interrupted: ${done.size} capture(s) of ${allJobs.length} kept\n[render-atlas] report: ${outDir}`,
        );
      let pages: string[] = [];
      if (viewerDir) {
        try {
          pages = writeReportPages(outDir, viewerDir);
        } catch (error) {
          log(`[render-atlas] ✗ gallery not written: ${firstLine(error)}`);
        }
      }
      return { summary, outDir, pages };
    };
    if (viewerDir) {
      try {
        for (const page of writeReportPages(outDir, viewerDir, liveData())) {
          log(
            `[render-atlas] ${path.basename(page, ".html").padEnd(9)} ${pathToFileURL(page).href} (live)`,
          );
        }
        await onLive?.(outDir);
        const refresh = () => {
          try {
            writeAtlasData(outDir, liveData(), true);
            // Dès maintenant : du code modifié pendant la capture rend « Outdated » les images déjà faites.
            const json = newSources && sourcesJson();
            if (json) writeJson(path.join(outDir, SOURCES_FILE), json, false);
            newSources = false;
          } catch {
            // Prochaine écriture dans une seconde.
          }
        };
        if (!stopped) liveTimer = setInterval(refresh, LIVE_MS);
      } catch (error) {
        log(`[render-atlas] ✗ live gallery not written: ${firstLine(error)}`);
      }
    }
    if (selection && !stopped) {
      let given = 0;
      const givePages = () => {
        const ready = [...done.values()].filter((r) => !needsRetry(r)).length;
        if (ready === given) return;
        given = ready;
        selection.onPages?.(outDir, {
          ...liveData((r) => !needsRetry(r)),
          [SOURCES_FILE]: sourcesJson(),
        });
      };
      liveTimer = setInterval(() => {
        try {
          givePages();
          // Après les pages finies : il ne reste que les états et scénarios de celles en cours.
          if (options.states) selection.onStates?.(outDir, peekStates(outDir));
          if (options.scenarios) selection.onScenarios?.(outDir, peekScenarios(outDir));
        } catch (error) {
          // Le rapport reçoit de toute façon ces pages à la fin.
          log(`[render-atlas] ⚠ pages not updated yet: ${firstLine(error)}`);
        }
      }, LIVE_MS);
    }
    if (!stopped) browser = await launchBrowser();
    // Arrêt pendant le lancement : le nettoyage est passé avant ce navigateur.
    if (stopped) await closeBrowser();
    for (let i = 0; i < personas.length && !stopped; i++) {
      if (i > 0) {
        current = await prepare(personas[i], false);
      }
      const common = {
        browser: browser!,
        config,
        options,
        session,
        data: current.data,
        persona: current.persona,
        outDir,
        log,
        fingerprint,
        known: selection?.known,
        statesAnywhere: selection?.statesAnywhere,
        onResult: keep,
        stopped: () => stopped,
      };
      const mine = await runJobs({ ...common, jobs: current.jobs, workers: options.workers });
      const retry = mine.filter(needsRetry);
      if (retry.length && !stopped) {
        log(`[render-atlas] retrying ${retry.length} page(s) with 1 worker`);
        const retryJobs = current.jobs.filter((job) =>
          retry.some((r) => r.url === job.url && r.viewport === job.viewport),
        );
        await runJobs({ ...common, jobs: retryJobs, workers: 1 });
      }
      // Persona finie : sa session est révoquée avant la suivante.
      const finished = session;
      session = null;
      if (finished) await revoke(finished, current.persona);
    }
    if (!stopped) written = write(false);
    if (!written) throw new Error("capture stopped");
    return written;
  } catch (error) {
    // Navigateur fermé par l'arrêt : l'erreur en vient, le rapport partiel est déjà écrit.
    if (stopped && written) return written;
    stopped = true;
    interrupt();
    throw error;
  } finally {
    stopLive();
    await cleanup();
  }
}
