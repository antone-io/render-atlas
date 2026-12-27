import { mkdirSync } from "node:fs";
import path from "node:path";

import type { BrowserContext, Page, Request } from "playwright";

import { DEFAULT_SCREENSHOT, type ResolvedScreenshot } from "../config/screenshot.js";
import { REDIRECT_PREFIX } from "../report/status.js";
import type { PageResult, ScenariosNote, StatesNote } from "../report/types.js";
import { readPngSize } from "../utils/png-size.js";
import { addCss } from "./browser.js";
import { personaDir, type Job } from "./jobs.js";
import { installMocks, mockWarnings, type PageMocks } from "./mocks/install.js";
import { watchModules } from "./modules.js";

export type PageSettings = {
  /** Sélecteur des chargements visibles, vide pour ne rien attendre. */
  loadingSelector: string;
  requests: string[];
  /** Erreurs connues (morceaux de texte), sans avertissement. */
  ignoreErrors?: string[];
  ignoreLoaders: boolean;
  scale: number;
  /** Réglages de la config pour cette route. Absent : les défauts. */
  screenshot?: ResolvedScreenshot;
  /** Réponses simulées de la route (config `mocks`), en place dès l'ouverture. */
  mocks?: PageMocks;
  /** Étape en cours, pour le log en direct. */
  progress?: (message: string) => void;
  /** Étapes jouées sur une page prête (`--states`, `--scenarios`). `reload` la remet en état. */
  afterCapture?: (
    page: Page,
    job: Job,
    reload: () => Promise<void>,
  ) => Promise<{ states?: StatesNote | null; scenarios?: ScenariosNote | null }>;
  /** Case, radio ou interrupteur à cocher sur la page prête, noté dans le rapport. */
  hasToggles?: (page: Page) => Promise<boolean>;
  /** Fichiers du projet chargés par le navigateur, états et scénarios compris. Null : pas sûr. */
  onModules?: (files: ReadonlySet<string> | null) => void;
};

const NAV_TIMEOUT = 60_000;
// Page sans fin (chargement au défilement) : on s'arrête après ce nombre d'écrans.
const MAX_SCROLL_STEPS = 60;
const IMAGES_TIMEOUT = 10_000;
const QUIET_MS = 500;

/** Requête attendue : morceau d'URL donné, sinon tout fetch et XHR. */
export function isWatched(url: string, resourceType: string, requests: string[]): boolean {
  if (requests.length) return requests.some((r) => url.includes(r));
  return resourceType === "fetch" || resourceType === "xhr";
}

/** Premières lignes non vides : un message React commence souvent par un saut de ligne. */
export function firstLines(text: unknown): string {
  return String(text)
    .replace(/%[osdifcO]/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
}

const LOADING = "loading still visible";
const EMPTY_MAIN = "main content still empty";

/**
 * Ce que la page attend encore, null si rien : un chargement visible, ou une zone principale sans
 * contenu. Un site lent garde parfois un `<main>` vide sous l'en-tête, sans requête ni chargement :
 * la page a l'air au repos. Sans `<main>`, rien ne dit où est le contenu : pas de contrôle.
 */
function pendingContent(page: Page, settings: PageSettings): Promise<string | null> {
  if (settings.ignoreLoaders) return Promise.resolve(null);
  return page
    .evaluate(
      ({ loaders, loading, emptyMain }) => {
        // Skeleton gardé monté à opacity 0 : invisible, ignoré.
        const shown = (el: Element) =>
          el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        const visible = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && shown(el);
        };
        if (loaders && [...document.querySelectorAll(loaders)].some(visible)) return loading;
        const main = 'main, [role="main"]';
        const media =
          "img, svg, canvas, video, iframe, object, embed, input, textarea, select, button";
        const filled = (el: HTMLElement) =>
          Boolean(el.innerText.trim()) ||
          [...el.querySelectorAll("*")].some(
            (child) =>
              (child.shadowRoot ||
                child.matches(media) ||
                getComputedStyle(child).backgroundImage !== "none") &&
              visible(child),
          );
        // La plus profonde : une coque peut mettre l'en-tête de la page dans son propre `<main>`.
        const mains = [...document.querySelectorAll<HTMLElement>(main)].filter(
          (el) => shown(el) && !el.querySelector(main),
        );
        return mains.length && !mains.some(filled) ? emptyMain : null;
      },
      { loaders: settings.loadingSelector, loading: LOADING, emptyMain: EMPTY_MAIN },
    )
    .catch(() => LOADING);
}

/**
 * Attend une page au repos : aucune requête attendue en cours, ni chargement visible, ni zone
 * principale vide, le tout pendant QUIET_MS d'affilée (un skeleton peut apparaître après un premier
 * contrôle vide). Rend false si le délai expire avec un chargement encore visible ou une zone vide.
 */
async function waitForReady(
  page: Page,
  inflight: Set<Request>,
  settings: PageSettings,
): Promise<boolean> {
  await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => false);
  const deadline = Date.now() + (settings.screenshot ?? DEFAULT_SCREENSHOT).timeoutMs;
  let quietSince = 0;
  while (Date.now() < deadline) {
    const pending = await pendingContent(page, settings);
    if (inflight.size === 0 && !pending) {
      quietSince ||= Date.now();
      if (Date.now() - quietSince >= QUIET_MS) return true;
    } else {
      quietSince = 0;
    }
    await page.waitForTimeout(100);
  }
  // Délai écoulé : seul le contenu compte (une requête lente seule ne bloque pas).
  return !(await pendingContent(page, settings));
}

/**
 * Sections en `content-visibility: auto` : Chromium ne les dessine pas hors de l'écran, elles
 * seraient vides sur la capture pleine page. `hidden` est gardé (caché exprès). Rend leur nombre.
 */
function revealSections(page: Page): Promise<number> {
  return page.evaluate(() => {
    const sections = [...document.querySelectorAll<HTMLElement>("body *")].filter(
      (el) => el.style && getComputedStyle(el).getPropertyValue("content-visibility") === "auto",
    );
    for (const el of sections) el.style.setProperty("content-visibility", "visible", "important");
    return sections.length;
  });
}

/** Défile jusqu'en bas, attend les images, puis revient en haut. */
async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(
    async ({ maxSteps, imagesTimeout }) => {
      const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
      for (let step = 1; step <= maxSteps; step++) {
        const y = step * window.innerHeight;
        window.scrollTo({ top: y, behavior: "instant" });
        await pause(100);
        if (y >= document.documentElement.scrollHeight) break;
      }
      const deadline = Date.now() + imagesTimeout;
      // Image cachée ou hors de la largeur (menu fermé, carrousel) : peut ne jamais charger.
      const pending = () =>
        [...document.images].some((img) => {
          const { left, right } = img.getBoundingClientRect();
          return !img.complete && img.checkVisibility() && right >= 0 && left <= window.innerWidth;
        });
      while (pending() && Date.now() < deadline) await pause(100);
      window.scrollTo({ top: 0, behavior: "instant" });
    },
    { maxSteps: MAX_SCROLL_STEPS, imagesTimeout: IMAGES_TIMEOUT },
  );
}

/**
 * Réglages de la config joués sur une page au repos : `waitFor`, `scroll`, `delayMs`.
 * Rend `ready` à jour et un avertissement si l'élément attendu manque.
 */
async function applyScreenshot(
  page: Page,
  inflight: Set<Request>,
  settings: PageSettings,
  ready: boolean,
): Promise<{ ready: boolean; warning: string | null }> {
  const shot = settings.screenshot ?? DEFAULT_SCREENSHOT;
  let warning: string | null = null;
  if (shot.waitFor) {
    warning = await page
      .locator(shot.waitFor)
      .first()
      .waitFor({ state: "visible", timeout: shot.timeoutMs })
      .then(() => null)
      .catch(() => `waitFor not visible: ${shot.waitFor}`);
  }
  const revealed = shot.fullPage ? await revealSections(page) : 0;
  if (shot.scroll) await scrollThrough(page);
  // L'élément attendu, une section dessinée ou le défilement ont pu lancer d'autres requêtes.
  if (shot.waitFor || revealed || shot.scroll) ready = await waitForReady(page, inflight, settings);
  if (shot.delayMs) await page.waitForTimeout(shot.delayMs);
  return { ready, warning };
}

/** Écoute les erreurs de la page : JS, console, réponses en erreur (GraphQL compris). */
function watchPage(page: Page, settings: PageSettings) {
  const inflight = new Set<Request>();
  const pageErrors: string[] = [];
  const requestErrors: string[] = [];
  page.on("request", (req) => {
    if (isWatched(req.url(), req.resourceType(), settings.requests)) inflight.add(req);
  });
  page.on("requestfinished", (req) => inflight.delete(req));
  page.on("requestfailed", (req) => inflight.delete(req));
  page.on("response", (res) => {
    const req = res.request();
    if (!isWatched(res.url(), req.resourceType(), settings.requests)) return;
    let operation = new URL(res.url()).pathname;
    try {
      operation =
        (req.postDataJSON() as { operationName?: string } | null)?.operationName ?? operation;
    } catch {
      // Corps non JSON (GET, upload) : le chemin suffit.
    }
    const isJson = (res.headers()["content-type"] ?? "").includes("json");
    const body = isJson ? res.json().catch(() => null) : Promise.resolve(null);
    void body.then((json: { errors?: Array<{ message?: string }> } | null) => {
      const message = json?.errors?.[0]?.message;
      if (message || res.status() >= 400)
        requestErrors.push(`${operation}: ${message ?? `HTTP ${res.status()}`}`);
    });
  });
  page.on("pageerror", (error) =>
    pageErrors.push(firstLines(error.message) || firstLines(error.stack) || error.name),
  );
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const where = msg.location()?.url?.split("?")[0] ?? "";
    const fallback = () => firstLines(msg.text()) || `(empty message) ${where}`.trim();
    // Message en %o : on lit les arguments pour garder le texte utile.
    Promise.all(
      msg
        .args()
        .map((arg) =>
          arg.evaluate((v) => (v instanceof Error ? `${v.name}: ${v.message}` : String(v))),
        ),
    )
      .then((parts) => pageErrors.push(firstLines(parts.join(" ")) || fallback()))
      .catch(() => pageErrors.push(fallback()));
  });
  return { inflight, pageErrors, requestErrors };
}

export async function capturePage(
  context: BrowserContext,
  job: Job,
  outDir: string,
  settings: PageSettings,
): Promise<PageResult> {
  const started = Date.now();
  const { guest: _guest, ...base } = job;
  const file = path.join(...personaDir(job), job.locale, job.viewport, `${job.routeKey}.png`);
  const page = await context.newPage();
  const { inflight, pageErrors, requestErrors } = watchPage(page, settings);
  const modules = watchModules(page);
  const say = settings.progress ?? (() => undefined);
  const shot = settings.screenshot ?? DEFAULT_SCREENSHOT;
  try {
    if (shot.colorScheme) await page.emulateMedia({ colorScheme: shot.colorScheme });
    if (shot.hide.length)
      await addCss(page, `${shot.hide.join(", ")} { display: none !important; }`);
    if (settings.mocks) await installMocks(page, [settings.mocks.layer], settings.mocks);
    say("opening…");
    const response = await page.goto(job.url, {
      waitUntil: "domcontentloaded",
      timeout: NAV_TIMEOUT,
    });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => undefined);
    say(`loaded (HTTP ${response?.status() ?? "?"}), waiting for a quiet page…`);
    let ready = await waitForReady(page, inflight, settings);
    // Hydratation lente (next dev chargé) : page vide au repos, skeletons ensuite. Second tour.
    if (ready && !settings.ignoreLoaders) {
      await page.waitForTimeout(1500);
      if (await pendingContent(page, settings))
        ready = await waitForReady(page, inflight, settings);
    }
    const applied = await applyScreenshot(page, inflight, settings, ready);
    ready = applied.ready;
    mkdirSync(path.dirname(path.join(outDir, file)), { recursive: true });
    await page.screenshot({
      path: path.join(outDir, file),
      fullPage: shot.fullPage,
      animations: "disabled",
      timeout: NAV_TIMEOUT,
    });
    const capturedAt = new Date().toISOString();
    const mocks = [...(settings.mocks?.layer.answered ?? [])];
    say(shot.fullPage ? "full page captured" : "visible part captured");
    // Skeleton apparu pendant la capture : la page n'était pas finie.
    const pending = await pendingContent(page, settings);
    if (pending) ready = false;
    const status = response?.status() ?? 0;
    const finalUrl = page.url();
    const textLength = await page.evaluate(() => document.body?.innerText.trim().length ?? 0);
    const networkError = finalUrl.startsWith("chrome-error:");
    // Page vide ou en erreur : ses éléments ne sont pas ceux de la page attendue.
    const pageReady = status < 500 && ready && textLength >= 20 && !networkError;
    const reload = async () => {
      // La page suivante repart de zéro : ce qu'un menu ouvert a chargé serait oublié.
      await modules.read();
      await page.goto(finalUrl, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
      await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => undefined);
      const again = await waitForReady(page, inflight, settings);
      await applyScreenshot(page, inflight, settings, again);
    };
    // Erreurs figées avant les états et scénarios : une requête bloquée par la garde
    // d'écriture n'est pas une erreur de la page (sinon la page serait reprise pour rien).
    const unknown = (text: string) => !settings.ignoreErrors?.some((known) => text.includes(known));
    const pageErrorsAtCapture = pageErrors.filter(unknown);
    const requestErrorsAtCapture = requestErrors.filter(unknown);
    const toggles = pageReady
      ? await settings.hasToggles?.(page).catch(() => undefined)
      : undefined;
    const extra =
      pageReady && settings.afterCapture ? await settings.afterCapture(page, job, reload) : {};
    await modules.read();
    settings.onModules?.(modules.files());
    const warnings: string[] = [];
    if (!ready) warnings.push(pending ?? LOADING);
    if (textLength < 20) warnings.push("empty page");
    if (applied.warning) warnings.push(applied.warning);
    // Après les états et scénarios : eux aussi peuvent appeler une réponse de la route.
    if (settings.mocks) warnings.push(...mockWarnings(settings.mocks.layer));
    if (requestErrorsAtCapture.length)
      warnings.push(`request: ${requestErrorsAtCapture[0]!.slice(0, 120)}`);
    if (pageErrorsAtCapture.length)
      warnings.push(`JS error: ${pageErrorsAtCapture[0]!.slice(0, 120)}`);
    if (networkError) warnings.push("browser network error page");
    else if (finalUrl.split("?")[0] !== job.url)
      warnings.push(`${REDIRECT_PREFIX} ${new URL(finalUrl).pathname}`);
    const size = readPngSize(path.join(outDir, file));
    return {
      ...base,
      file,
      capturedAt,
      width: size ? Math.round(size.width / settings.scale) : null,
      height: size ? Math.round(size.height / settings.scale) : null,
      status,
      finalUrl,
      warnings,
      ...(mocks.length ? { mocks } : {}),
      loading: !ready,
      ...(toggles === undefined ? {} : { toggles }),
      ok: status < 500 && ready && !networkError,
      ms: Date.now() - started,
      ...extra,
    };
  } catch (error) {
    return {
      ...base,
      file: null,
      ok: false,
      error: (error as Error).message.split("\n")[0],
      ms: Date.now() - started,
    };
  } finally {
    await page.close().catch(() => undefined);
  }
}
