import path from "node:path";

import type { Page } from "playwright";

import type { ResolvedConfig } from "../config/load-config.js";
import {
  endScenario,
  replaceScenario,
  scenarioId,
  withNewSteps,
} from "../report/live-scenarios.js";
import { writeJson } from "../report/read-report.js";
import type {
  ScenarioRecord,
  ScenarioStepRecord,
  ScenariosReport,
} from "../report/scenarios-types.js";
import type { ScenariosNote } from "../report/types.js";
import { personaDir, type Job } from "./jobs.js";
import { installMocks, mockLayer, mockWarnings, type PageMocks } from "./mocks/install.js";
import { checkUrl, stepErrors, watchErrors } from "./scenarios/errors.js";
import { installWriteGuard } from "./scenarios/guard.js";
import { validateScenario, type Messages } from "./scenarios/registry.js";
import { runStep, stepLabel } from "./scenarios/steps.js";

export type ScenariosSettings = {
  config: ResolvedConfig;
  reload: () => Promise<void>;
  /** Réponses simulées de la route (config `mocks`), complétées par celles de chaque scénario. */
  mocks?: PageMocks;
  /** Étape en cours, pour le log en direct. */
  progress?: (message: string) => void;
};

/** Scénario joué. `before` : son essai précédent, montré tant que celui-ci n'est pas fini. */
type Played = { entry: ScenarioRecord; before?: ScenarioRecord };

// Par dossier de rapport, puis par page et scénario : un nouvel essai de la page remplace l'entrée.
const results = new Map<string, Map<string, Played>>();
// Messages lus une fois par fonction `messages` et par langue (plusieurs pages en parallèle).
const messagesCache = new WeakMap<object, Map<string, Promise<Messages>>>();

const firstLine = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0]!;

function loadMessages(config: ResolvedConfig, locale: string): Promise<Messages> {
  const read = config.messages;
  if (!read) return Promise.resolve({});
  let byLocale = messagesCache.get(read);
  if (!byLocale) messagesCache.set(read, (byLocale = new Map()));
  if (!byLocale.has(locale))
    byLocale.set(
      locale,
      Promise.resolve().then(() => read(locale)),
    );
  return byLocale.get(locale)!;
}

/**
 * Joue les scénarios de la route sur une page déjà chargée, écritures bloquées.
 * Chaque scénario est validé avant de jouer, puis part d'une page rechargée : `reload` rouvre
 * l'URL de départ, même après un scénario `navigate` qui a changé de page.
 * Rend null si la route n'a pas de scénario.
 */
export async function captureScenarios(
  page: Page,
  job: Job,
  outDir: string,
  settings: ScenariosSettings,
): Promise<ScenariosNote | null> {
  const { config, reload, mocks: routeMocks } = settings;
  const scenarios = config.scenarios[job.route] ?? [];
  if (!scenarios.length) return null;
  const started = Date.now();
  const messages = await loadMessages(config, job.locale);
  let played = results.get(outDir);
  if (!played) results.set(outDir, (played = new Map()));
  const dir = path.join("scenarios", ...personaDir(job), job.locale, job.viewport, job.routeKey);
  const blocked: string[] = [];
  const say = settings.progress ?? (() => undefined);
  const removeGuard = await installWriteGuard(page, blocked, config.allowWrites);
  const watch = watchErrors(page);
  const note = { scenarios: scenarios.length, ok: 0, captures: 0, blocked: 0, ms: 0 };
  try {
    for (const scenario of scenarios) {
      const scenarioStarted = Date.now();
      const entry: ScenarioRecord = {
        route: job.route,
        routeKey: job.routeKey,
        locale: job.locale,
        viewport: job.viewport,
        url: job.url,
        ...(job.persona ? { persona: job.persona } : {}),
        name: String(scenario?.name),
        title: String(scenario?.title ?? scenario?.name),
        status: "failed",
        steps: [],
        blocked: [],
      };
      const id = scenarioId(entry);
      const last = played.get(id);
      const before = last && shownOf(last);
      played.set(id, before?.steps.some((step) => step.file) ? { entry, before } : { entry });
      const problems = validateScenario(scenario, [messages]);
      if (problems.length) {
        entry.error = `invalid scenario: ${problems.join("; ")}`;
        continue;
      }
      entry.running = true;
      const blockedBefore = blocked.length;
      const own = mockLayer(scenario.mocks);
      const shared = mockLayer(routeMocks?.layer.mocks);
      const removeMocks = await installMocks(
        page,
        [own, shared],
        { data: routeMocks?.data ?? {}, allowedHosts: config.allowedHosts },
        { blocked, allowWrites: config.allowWrites },
      );
      try {
        try {
          await reload();
          const viewport = page.viewportSize();
          if (viewport) await page.mouse.move(viewport.width - 1, viewport.height - 1);
        } catch (error) {
          entry.error = `reload: ${firstLine(error)}`;
          continue;
        }
        const startUrl = page.url();
        const navigate = scenario.navigate === true;
        const ctx = { page, messages, outDir, dir, scenario, config, locale: job.locale };
        // Erreurs du rechargement : elles appartiennent à la page, pas à une étape.
        await watch.take();
        let failed = false;
        for (const [i, step] of scenario.steps.entries()) {
          const record: ScenarioStepRecord = {
            action: step.action,
            label: stepLabel(step),
            status: "ok",
          };
          if (step.action === "capture") record.name = step.name;
          entry.steps.push(record);
          if (failed) {
            record.status = "skipped";
            continue;
          }
          const before = page.url();
          const blockedAtStart = blocked.length;
          try {
            Object.assign(record, await runStep(ctx, step));
            const url = checkUrl({
              startUrl,
              before,
              after: page.url(),
              navigate,
              allowedHosts: config.allowedHosts,
            });
            if (url) record.url = url;
            if (record.file) note.captures++;
          } catch (error) {
            failed = true;
            record.status = "failed";
            record.reason = firstLine(error).slice(0, 200);
          }
          const errors = stepErrors(await watch.take(), blocked.length > blockedAtStart);
          if (errors.length) record.errors = errors;
          say(
            `scenario "${entry.name}" ${i + 1}/${scenario.steps.length} ${record.status === "ok" ? "✓" : "✗"} ${record.label}${record.reason ? ` (${record.reason})` : ""}`,
          );
        }
        entry.blocked = [...new Set(blocked.slice(blockedBefore))];
        entry.status = failed ? "failed" : "ok";
        if (!failed) note.ok++;
        entry.ms = Date.now() - scenarioStarted;
      } finally {
        await removeMocks();
        const answered = [...new Set([...own.answered, ...shared.answered])];
        // Une réponse de la route appelée ici compte pour la page ; jamais appelée : la page le dit.
        for (const name of shared.called) routeMocks?.layer.called.add(name);
        const warnings = [...mockWarnings(own), ...shared.problems];
        if (answered.length) entry.mocks = answered;
        if (warnings.length) entry.warnings = warnings;
        for (const warning of warnings) say(`scenario "${entry.name}" ⚠ ${warning}`);
        delete entry.running;
      }
    }
  } finally {
    watch.stop();
    await removeGuard();
  }
  note.blocked = blocked.length;
  note.ms = Date.now() - started;
  return note;
}

/** Un nouvel essai réécrit les mêmes fichiers : ses images, puis celles de l'essai précédent. */
function shownOf({ entry, before }: Played): ScenarioRecord {
  if (!before || (entry.status === "ok" && !entry.running)) return entry;
  const shown = replaceScenario(before, entry) ?? entry;
  if (entry.running || shown === entry) return shown;
  return { ...shown, steps: withNewSteps(before, entry).steps };
}

/** Contenu actuel de `scenarios.json` (run en cours). */
export function peekScenarios(outDir: string): ScenariosReport {
  return { version: 1, scenarios: [...(results.get(outDir)?.values() ?? [])].map(shownOf) };
}

/** Réunit les scénarios de toutes les pages dans `scenarios.json` et rend son contenu. */
export function writeScenariosJson(outDir: string): ScenariosReport {
  const data = peekScenarios(outDir);
  data.scenarios = data.scenarios.map(endScenario);
  writeJson(path.join(outDir, "scenarios.json"), data);
  results.delete(outDir);
  return data;
}
