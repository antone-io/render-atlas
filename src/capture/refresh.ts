import { existsSync, readFileSync, rmdirSync, rmSync, utimesSync } from "node:fs";
import path from "node:path";

import type { ResolvedConfig } from "../config/load-config.js";
import { endScenario, replaceScenario, scenarioId } from "../report/live-scenarios.js";
import { recoverReport, writeJson } from "../report/read-report.js";
import type { ScenarioRecord, ScenariosReport } from "../report/scenarios-types.js";
import { shownIn } from "../report/shown.js";
import { pageId, type PageSources, type SourcesJson } from "../report/sources-types.js";
import {
  VARIANT_KEYS,
  type StatesItem,
  type StatesJson,
  type StatesPage,
  type StateShot,
  type VariantKey,
} from "../report/states-types.js";
import type { PageResult, Summary } from "../report/types.js";
import { beginStep, cancelStep, type UndoStep } from "../report/undo.js";
import { writeReportPages } from "../report/write-pages.js";
import { fromSourcesJson, toSourcesJson } from "../sources/fingerprint.js";
import { readSources, SOURCES_FILE, stalePages } from "../sources/stale.js";
import type { Job } from "./jobs.js";
import { captureOptions, type CaptureOptions } from "./options.js";
import { runCapture, type Logger, type Selection } from "./run.js";
import { ON_DEMAND } from "./states.js";
import { itemId, pageItemId } from "./states/store.js";

/** Dossier des pages refaites, dans le rapport. `_` : ne peut pas être une persona. */
export const REFRESH_DIR = "_refresh";

export type RefreshResult = {
  /** Pages mises à jour. */
  refreshed: string[];
  /** Pages non refaites, avec la raison : leur image d'avant reste. */
  kept: Array<{ id: string; reason: string }>;
};

const readJson = <T>(file: string): T | null =>
  existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;

/** Page d'un élément ou d'un scénario : `routeKey` est dans `page` pour un état. */
const pageOf = (item: Pick<StatesItem, "persona" | "locale" | "viewport" | "page">) =>
  pageId({ ...item, routeKey: item.page.routeKey });

/**
 * Pages choisies → captures : même URL, langue, écran et compte. L'adresse de l'app est celle de la
 * config d'aujourd'hui (le port a pu changer).
 */
export function refreshJobs(
  summary: Summary,
  ids: string[],
  config: Pick<ResolvedConfig, "baseUrl" | "guestRoutes" | "viewports" | "personas">,
): { jobs: Job[]; kept: RefreshResult["kept"] } {
  const byId = new Map(summary.results.map((r) => [pageId(r), r]));
  const jobs: Job[] = [];
  const kept: RefreshResult["kept"] = [];
  for (const id of new Set(ids)) {
    const r = byId.get(id);
    if (!r) throw new Error(`Unknown page in this report: ${id}`);
    const persona = config.personas.some((p) => p.id === r.persona);
    const reason = !config.viewports[r.viewport]
      ? `viewport "${r.viewport}" is not in the config`
      : r.persona && !persona
        ? `persona "${r.persona}" is not in the config`
        : !r.persona && config.personas.length
          ? "captured without persona, and the config now has some"
          : null;
    if (reason) {
      kept.push({ id, reason });
      continue;
    }
    jobs.push({
      route: r.route,
      routeKey: r.routeKey,
      locale: r.locale,
      viewport: r.viewport,
      guest: config.guestRoutes.includes(r.route),
      url: r.url.startsWith(summary.baseUrl)
        ? config.baseUrl + r.url.slice(summary.baseUrl.length)
        : r.url,
      ...(r.persona ? { persona: r.persona } : {}),
    });
  }
  return { jobs, kept };
}

/** Éléments des pages gardées, sans mention des pages refaites (elles la remettront). */
function otherStates(states: StatesJson | null, redone: Set<string>): StatesItem[] {
  return (states?.items ?? [])
    .filter((item) => !redone.has(pageOf(item)))
    .map((item) => ({
      ...item,
      alsoOn: (item.alsoOn ?? []).filter((routeKey) => !redone.has(pageId({ ...item, routeKey }))),
    }));
}

/** Un état déjà capturé n'est pas remplacé par une simple note (clic impossible…). */
const isShown = (shot: StateShot | undefined) => Boolean(shot?.file || shot?.same);

/**
 * États demandés (`--variants`) → rapport : ajoutés à ceux de leur page. Les autres états de la page
 * et les éléments des autres pages ne changent pas.
 */
function addVariants(
  old: StatesJson | null,
  next: StatesJson,
  redone: ReadonlySet<string>,
): StatesJson {
  const items = new Map((old?.items ?? []).map((item) => [pageItemId(item), item]));
  for (const item of next.items) {
    if (!redone.has(pageOf(item))) continue;
    const id = pageItemId(item);
    const known = items.get(id);
    if (!known) {
      items.set(id, item);
      continue;
    }
    const shots = Object.entries(item.states).filter(
      ([key, shot]) => isShown(shot) || !isShown(known.states[key as keyof StatesItem["states"]]),
    );
    if (!shots.length) continue;
    const { error: _error, ...before } = known;
    items.set(id, {
      ...before,
      ...(item.error ? { error: item.error } : {}),
      occurrences: item.occurrences,
      // Son repos est repris aussi : le texte suit l'image.
      text: item.text,
      states: { ...known.states, ...Object.fromEntries(shots) },
    });
  }
  const pages = new Map((old?.pages ?? []).map((page) => [pageId(page), page]));
  for (const page of next.pages) {
    const id = pageId(page);
    if (!redone.has(id)) continue;
    const known: StatesPage = pages.get(id) ?? page;
    const captured = [...items.values()].filter((item) => pageOf(item) === id).length;
    pages.set(id, { ...known, captured, truncated: known.truncated || page.truncated });
  }
  return { items: [...items.values()], pages: [...pages.values()] };
}

/** Une bonne image n'est pas remplacée par celle d'un site arrêté ou en erreur. */
function refusal(next: PageResult, before: PageResult): string | null {
  if (!next.file) return next.error ?? "no image";
  if (next.ok || !before.ok) return null;
  // Le code HTTP d'abord : une erreur du site laisse aussi une page vide.
  if (next.status && next.status >= 400) return `HTTP ${next.status}`;
  return next.warnings?.[0] ?? (next.loading ? "loading still visible" : `HTTP ${next.status}`);
}

/** États demandés mais pas pris : la page reste comme avant, avec la raison. */
function missingStates({ states }: PageResult): string | null {
  if (!states) return "variants not captured: the page was not ready";
  return "error" in states ? `variants not captured: ${states.error}` : null;
}

/** Élément dont les images sont dans le dossier du rafraîchissement. */
const movedItem = (item: StatesItem, moved: (file: string) => string): StatesItem => ({
  ...item,
  states: Object.fromEntries(
    Object.entries(item.states).map(([key, shot]) => [
      key,
      shot.file ? { ...shot, file: moved(shot.file) } : shot,
    ]),
  ),
});

/** Scénario dont les images sont dans le dossier du rafraîchissement. */
const movedScenario = (s: ScenarioRecord, moved: (file: string) => string): ScenarioRecord => ({
  ...s,
  steps: s.steps.map((step) => (step.file ? { ...step, file: moved(step.file) } : step)),
});

const scenariosById = (report: ScenariosReport | null | undefined) =>
  new Map((report?.scenarios ?? []).map((s) => [scenarioId(s), s]));

/** La galerie relit le rapport quand `summary.json` change : dit que ses images ont changé. */
function touchReport(target: string): void {
  const now = new Date();
  utimesSync(path.join(target, "summary.json"), now, now);
}

/** Image à montrer avant la fin de sa page : un élément encore au repos peut finir sans variante. */
const isReady = (item: StatesItem, variants: boolean) =>
  Object.entries(item.states).some(
    ([key, shot]) => isShown(shot) && (key !== "rest" || !variants || Boolean(item.shownBy)),
  );

/**
 * Met dans le rapport les états déjà pris des pages en cours (`waiting`) : chaque élément se voit
 * dès sa capture. La fin de la page (`mergeRefresh`) remet les mêmes, puis tout le reste.
 * Rend false si rien n'a changé.
 */
export function mergeStates(
  target: string,
  from: string,
  live: StatesJson,
  waiting: ReadonlySet<string>,
  variants = false,
): boolean {
  const moved = (file: string) => path.join(path.relative(target, from), file);
  const items = live.items
    .filter((item) => waiting.has(pageOf(item)) && isReady(item, variants))
    .map((item) => movedItem(item, moved));
  if (!items.length) return false;
  const file = path.join(target, "states.json");
  const old = readJson<StatesJson>(file);
  const next = addVariants(old, { items, pages: [] }, waiting);
  if (JSON.stringify(next) === JSON.stringify(old)) return false;
  writeJson(file, next);
  touchReport(target);
  return true;
}

/**
 * Une ligne par scénario à montrer des pages en cours (`waiting`) : elle change avec une image prise
 * ou sa fin. Rien que des lignes connues : rien à écrire, et le rapport n'est pas relu pour le savoir.
 */
export function scenarioLines(
  { scenarios }: ScenariosReport,
  waiting: ReadonlySet<string>,
): string[] {
  return scenarios.flatMap((s) => {
    const shots = s.steps.flatMap((step) => (step.file ? [`${step.file} ${step.capturedAt}`] : []));
    if (!waiting.has(pageId(s)) || (s.running && !shots.length)) return [];
    return [[scenarioId(s), s.running ?? s.status, ...shots].join("|")];
  });
}

/**
 * Met dans le rapport les étapes déjà prises des pages en cours (`waiting`) : chacune prend la place
 * de son ancienne image dès sa capture. `before` : scénarios d'avant le rafraîchissement.
 */
export function mergeScenarios(
  target: string,
  from: string,
  live: ScenariosReport,
  waiting: ReadonlySet<string>,
  before: ScenariosReport | null,
): void {
  const moved = (file: string) => path.join(path.relative(target, from), file);
  const file = path.join(target, "scenarios.json");
  const known = scenariosById(before);
  const shown = scenariosById(readJson<ScenariosReport>(file));
  for (const s of live.scenarios) {
    if (!waiting.has(pageId(s))) continue;
    const id = scenarioId(s);
    const next = replaceScenario(known.get(id), movedScenario(s, moved));
    // Même place dans le fichier : rien ne saute dans la galerie.
    if (next) shown.set(id, next);
  }
  writeJson(file, { version: 1, scenarios: [...shown.values()] } satisfies ScenariosReport);
  touchReport(target);
}

/**
 * Fin ou arrêt : un scénario coupé en plein milieu, ou d'une page refusée (`refused`), reprend toutes
 * ses images d'avant. Un scénario fini garde les nouvelles. Rend false si le rapport est comme avant.
 */
export function settleScenarios(
  target: string,
  before: ScenariosReport | null,
  refused: ReadonlySet<string>,
): boolean {
  const file = path.join(target, "scenarios.json");
  const now = readJson<ScenariosReport>(file);
  if (!now) return false;
  const known = scenariosById(before);
  const scenarios = now.scenarios.flatMap((s) =>
    s.running || refused.has(pageId(s)) ? (known.get(scenarioId(s)) ?? []) : [s],
  );
  if (JSON.stringify(scenarios) !== JSON.stringify(now.scenarios)) {
    if (before || scenarios.length) writeJson(file, { ...now, scenarios });
    else rmSync(file);
    touchReport(target);
  }
  return JSON.stringify(scenarios) !== JSON.stringify(before?.scenarios ?? []);
}

/** Page finalement refusée : ses états d'avant reviennent, comme son image. */
export function restoreStates(
  target: string,
  before: StatesJson | null,
  ids: ReadonlySet<string>,
): void {
  const file = path.join(target, "states.json");
  const now = readJson<StatesJson>(file);
  if (!now || !ids.size) return;
  const items = [
    ...now.items.filter((item) => !ids.has(pageOf(item))),
    ...(before?.items ?? []).filter((item) => ids.has(pageOf(item))),
  ];
  if (before || items.length) writeJson(file, { ...now, items });
  else rmSync(file);
  touchReport(target);
}

/**
 * Met les pages refaites dans le rapport. Leurs images restent dans `_refresh/<date>/` et les
 * anciennes ne bougent pas : seules les données changent de fichier. Un nouveau chemin évite aussi
 * au navigateur de montrer l'ancienne image, déjà chargée.
 * `done` : pages déjà mises, laissées telles quelles. `live` : données d'une capture en cours, dont
 * les fichiers ne sont pas encore écrits. `variants` : états ajoutés à ceux de la page, qui garde
 * aussi ses scénarios. `before` : états d'avant le rafraîchissement, si `mergeStates` a déjà ajouté
 * les nouveaux. `scenariosBefore` : pareil pour ses scénarios (`mergeScenarios`).
 */
export function mergeRefresh(
  target: string,
  from: string,
  done: ReadonlySet<string> = new Set(),
  live?: Record<string, unknown>,
  variants = false,
  before?: StatesJson | null,
  scenariosBefore?: ScenariosReport | null,
): RefreshResult {
  const nextJson = <T>(name: string) =>
    live ? ((live[name] ?? null) as T | null) : readJson<T>(path.join(from, name));
  const next = nextJson<Summary>("summary.json");
  const summary = readJson<Summary>(path.join(target, "summary.json"));
  if (!next || !summary) return { refreshed: [], kept: [] };
  const moved = (file: string) => path.join(path.relative(target, from), file);
  const at = new Date().toISOString();
  const kept: RefreshResult["kept"] = [];
  const fresh = new Map(
    next.results.flatMap((r) => (done.has(pageId(r)) ? [] : [[pageId(r), r] as const])),
  );
  const redone = new Set<string>();
  summary.results = summary.results.map((known) => {
    const id = pageId(known);
    const r = fresh.get(id);
    if (!r) return known;
    const reason = refusal(r, known) ?? (variants ? missingStates(r) : null);
    if (reason) {
      kept.push({ id, reason });
      return known;
    }
    redone.add(id);
    const { scenarios } = known;
    return {
      ...r,
      file: moved(r.file!),
      refreshedAt: at,
      ...(variants && scenarios ? { scenarios } : {}),
    };
  });
  const loading = summary.results.filter((r) => r.loading).length;
  const failed = summary.results.filter((r) => !r.ok && !r.loading).length;
  const ok = summary.results.length - failed - loading;
  summary.counts = { ...summary.counts, ok, failed, loading };

  const oldStates = readJson<StatesJson>(path.join(target, "states.json"));
  const captured = nextJson<StatesJson>("states.json");
  const newStates = captured && {
    ...captured,
    items: captured.items.map((item) => (redone.has(pageOf(item)) ? movedItem(item, moved) : item)),
  };
  if (newStates && variants)
    writeJson(path.join(target, "states.json"), addVariants(oldStates, newStates, redone));
  else if (newStates) {
    const items = new Map(otherStates(oldStates, redone).map((item) => [itemId(item), item]));
    for (const item of newStates.items) {
      const id = itemId(item);
      const known = items.get(id);
      if (!redone.has(pageOf(item))) {
        // Élément d'une autre page, vu de nouveau ici.
        if (known) known.alsoOn = [...new Set([...known.alsoOn, ...item.alsoOn])];
        continue;
      }
      const also = known ? [...known.alsoOn, known.page.routeKey] : [];
      items.set(id, { ...item, alsoOn: [...new Set([...item.alsoOn, ...also])] });
    }
    const pages = [
      ...(oldStates?.pages ?? []).filter((p) => !redone.has(pageId(p))),
      ...newStates.pages.filter((p) => redone.has(pageId(p))),
    ];
    writeJson(path.join(target, "states.json"), { items: [...items.values()], pages });
  }

  const newScenarios = nextJson<ScenariosReport>("scenarios.json");
  if (newScenarios) {
    const old = readJson<ScenariosReport>(path.join(target, "scenarios.json"));
    const known = scenariosById(scenariosBefore === undefined ? old : scenariosBefore);
    const played = newScenarios.scenarios
      .filter((s) => redone.has(pageId(s)))
      .map((s) => movedScenario(endScenario(s), moved))
      .map((s) => replaceScenario(known.get(scenarioId(s)), s) ?? s);
    // Page sans bilan de scénarios (pas prête, ou panne) : ceux qui n'ont pas joué restent.
    const cut = new Set(
      [...redone].filter((id) => {
        const note = fresh.get(id)?.scenarios;
        return note === undefined || (note && "error" in note);
      }),
    );
    const ids = new Set(played.map(scenarioId));
    const missed = [...known].flatMap(([id, s]) => (cut.has(pageId(s)) && !ids.has(id) ? [s] : []));
    const scenarios = [
      ...(old?.scenarios ?? []).filter((s) => !redone.has(pageId(s))),
      ...played,
      ...missed,
    ];
    writeJson(path.join(target, "scenarios.json"), { version: 1, scenarios });
  }

  const newSources = live ? nextJson<SourcesJson>(SOURCES_FILE) : readSources(from);
  const oldSources = readSources(target);
  const base = oldSources ?? newSources;
  if (base) {
    const read = (json: SourcesJson | null) =>
      json ? fromSourcesJson(json) : new Map<string, PageSources>();
    const pages = read(oldSources);
    const recent = read(newSources);
    // Variante ajoutée : les autres états et les scénarios de la page montrent encore l'ancien code.
    const older = new Set(
      variants ? ((before === undefined ? oldStates : before)?.items ?? []).map(pageOf) : [],
    );
    if (variants) for (const r of summary.results) if (r.scenarios) older.add(pageId(r));
    for (const id of redone) {
      const own = recent.get(id);
      const past = older.has(id) ? pages.get(id) : undefined;
      if (own && past) {
        const names = new Set(past.files.map(([file]) => file));
        const added = own.files.filter(([file]) => !names.has(file));
        pages.set(id, { ...past, files: [...past.files, ...added] });
      } else if (own) pages.set(id, own);
      else pages.delete(id);
    }
    const root = oldSources?.root ?? path.relative(target, path.resolve(from, base.root));
    writeJson(
      path.join(target, SOURCES_FILE),
      toSourcesJson(pages, { root, appDir: (newSources ?? base).appDir }),
      false,
    );
  }
  // En dernier : la galerie relit le rapport quand ce fichier change.
  writeJson(path.join(target, "summary.json"), summary);
  return { refreshed: [...redone], kept };
}

/**
 * Variantes à la demande (`checked`, `popup`) que chaque page montre : une page refaite remplace tous
 * ses états, et les perdrait.
 */
export function shownOnDemand(states: StatesJson | null): Record<string, VariantKey[]> {
  return Object.fromEntries(
    Object.entries(shownIn(states, null, null).variants)
      .map(([id, keys]) => [id, keys.filter((key) => ON_DEMAND.includes(key))] as const)
      .filter(([, keys]) => keys.length),
  );
}

/** Nom de l'action dans la galerie (annuler, refaire) : « Variants (hover) · 3 pages ». */
export function stepLabel(pages: number, variants?: VariantKey[]): string {
  const all = variants?.length === VARIANT_KEYS.length;
  const what = !variants
    ? "Capture again"
    : all
      ? "All variants"
      : `Variants (${variants.join(", ")})`;
  return `${what} · ${pages} ${pages === 1 ? "page" : "pages"}`;
}

/**
 * Site arrêté : dit tout de suite quoi faire, avant d'ouvrir des sessions et un navigateur. Un site
 * lent n'est pas arrêté : la capture a ses propres délais.
 */
export async function checkSite(baseUrl: string): Promise<void> {
  try {
    const res = await fetch(baseUrl, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    await res.body?.cancel();
  } catch (error) {
    const { code } = ((error as Error).cause ?? {}) as { code?: string };
    if (code === "ECONNREFUSED" || code === "ENOTFOUND")
      throw new Error(`${baseUrl} does not answer: start the site, then refresh again`, {
        cause: error,
      });
  }
}

/**
 * Refait des pages dans un rapport existant, avec ses réglages (densité, états, scénarios).
 * Sans `pages` : toutes celles dont le code a changé. Chaque page entre dans le rapport dès qu'elle
 * est finie, et chacun de ses états et étapes de scénario dès sa capture. Un arrêt garde les pages
 * déjà refaites, et les états et scénarios finis de la page en cours.
 * `variants` : seulement ces états, même sans `--states` au départ. L'image de la page est refaite
 * aussi : ses états et elle montrent le même code.
 */
export async function refreshReport(input: {
  config: ResolvedConfig;
  target: string;
  pages?: string[];
  /** États à ajouter à ces pages (`--variants`). */
  variants?: VariantKey[];
  /** Flags de la CLI (`--workers`). */
  flags?: Record<string, string>;
  log: Logger;
  onCleanup?: (cleanup: () => Promise<void>) => void;
  viewerDir?: string;
}): Promise<RefreshResult> {
  const { config, target, log, variants } = input;
  recoverReport(target);
  const summary = readJson<Summary>(path.join(target, "summary.json"));
  if (!summary) throw new Error(`No readable report (summary.json) in ${target}`);
  const ids = input.pages?.length ? input.pages : stalePages(target);
  const { jobs, kept } = refreshJobs(summary, ids, config);
  for (const { id, reason } of kept) log(`[render-atlas] ✗ ${id} not refreshed: ${reason}`);
  if (!jobs.length) {
    if (!kept.length) log("[render-atlas] nothing to refresh: no page changed since its capture");
    return { refreshed: [], kept };
  }
  await checkSite(config.baseUrl);
  const before = readJson<StatesJson>(path.join(target, "states.json"));
  const oldScenarios = readJson<ScenariosReport>(path.join(target, "scenarios.json"));
  // Rafraîchissement d'avant tué : plus rien n'y est en cours.
  const scenariosBefore = oldScenarios && {
    ...oldScenarios,
    scenarios: oldScenarios.scenarios.map(endScenario),
  };
  const limits = captureOptions({ ...input.flags, states: "true" }, config);
  const { states, scenarios, scale, statesMax, statesTime } = summary.options;
  const unique = (key: "locale" | "viewport") => [...new Set(jobs.map((job) => job[key]))];
  const options: CaptureOptions = {
    only: "",
    locales: unique("locale"),
    viewports: unique("viewport"),
    workers: limits.workers,
    scale: scale || limits.scale,
    states:
      states || variants
        ? {
            ...(variants ? { only: variants } : { also: shownOnDemand(before) }),
            max: statesMax ?? limits.states!.max,
            timeoutMs: statesTime ? statesTime * 1000 : limits.states!.timeoutMs,
          }
        : null,
    scenarios: Boolean(scenarios) && !variants,
    // Ordre de la config : une session après l'autre.
    personas: config.personas.map((p) => p.id).filter((id) => jobs.some((j) => j.persona === id)),
  };
  const redone = new Set(jobs.map((job) => pageId(job)));
  const merged = new Set<string>();
  let streamed = false;
  /** Scénarios déjà mis dans le rapport avant la fin de leur page (`scenarioLines`). */
  const played = new Set<string>();
  // Rapport d'avant, gardé juste avant le premier changement : un site ou une session en échec ne
  // laisse pas d'action à annuler.
  let step: UndoStep | null = null;
  const keepBefore = () => (step ??= beginStep(target, stepLabel(jobs.length, variants)));
  const merge = (from: string, live?: Record<string, unknown>) => {
    keepBefore();
    const result = mergeRefresh(
      target,
      from,
      merged,
      live,
      Boolean(variants),
      before,
      scenariosBefore,
    );
    for (const id of result.refreshed) {
      merged.add(id);
      // Lu par le lanceur (`UPDATED_LINE`) : la galerie retire l'attente de cette image.
      log(`[render-atlas] ✓ updated: ${id}`);
    }
    return result;
  };
  const selection: Selection = {
    jobs,
    known: summary.results,
    // États demandés pour cette page : pris même si elle mène à une autre page du rapport, et même
    // si une autre page a déjà ces éléments.
    statesAnywhere: Boolean(variants),
    states:
      states && !variants ? otherStates(readJson(path.join(target, "states.json")), redone) : [],
    onPages: (from, live) => void merge(from, live),
    onStates: (from, live) => {
      const waiting = new Set([...redone].filter((id) => !merged.has(id)));
      if (!live.items.some((item) => waiting.has(pageOf(item)))) return;
      keepBefore();
      if (mergeStates(target, from, live, waiting, Boolean(variants))) streamed = true;
    },
    onScenarios: (from, live) => {
      const waiting = new Set([...redone].filter((id) => !merged.has(id)));
      const lines = scenarioLines(live, waiting);
      if (lines.every((line) => played.has(line))) return;
      keepBefore();
      mergeScenarios(target, from, live, waiting, scenariosBefore);
      for (const line of lines) played.add(line);
    },
  };
  /** Rend false si aucun scénario n'a changé. */
  const settle = (refused: string[]) =>
    played.size > 0 && settleScenarios(target, scenariosBefore, new Set(refused));
  const work = async (): Promise<RefreshResult> => {
    const { outDir } = await runCapture(
      { ...config, outDir: path.join(target, REFRESH_DIR) },
      options,
      log,
      // L'arrêt attend aussi la mise à jour du rapport, sinon les pages déjà refaites seraient perdues.
      (stop) =>
        input.onCleanup?.(async () => {
          await stop();
          await finished.catch(() => undefined);
        }),
      undefined,
      undefined,
      selection,
    ).catch((error: unknown) => {
      settle([]);
      throw error;
    });
    const last = merge(outDir);
    const refused = last.kept.map(({ id }) => id);
    if (streamed) restoreStates(target, before, new Set(refused));
    const changed = settle(refused);
    if (step && !merged.size && !changed && (!streamed || refused.length === redone.size))
      cancelStep(target, step);
    try {
      // Arrêt avant la première page : dossier vide, retiré.
      rmdirSync(outDir);
    } catch {
      // Il contient les nouvelles images.
    }
    for (const { id, reason } of last.kept)
      log(`[render-atlas] ✗ ${id} kept its previous image: ${reason}`);
    if (input.viewerDir && merged.size) {
      try {
        writeReportPages(target, input.viewerDir);
      } catch (error) {
        log(`[render-atlas] ✗ file:// pages not updated: ${(error as Error).message}`);
      }
    }
    return { refreshed: [...merged], kept: [...kept, ...last.kept] };
  };
  const finished = work();
  return finished;
}
