import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Locator, Page } from "playwright";

import type { ResolvedConfig } from "../../config/load-config.js";
import { readPngSize } from "../../utils/png-size.js";
import { localeUrl } from "../jobs.js";
import { localizedPath, pathMatches } from "./errors.js";
import { DANGER_RE, resolveText, type Messages } from "./registry.js";
import type { Scenario, ScenarioStep, ScenarioTarget, ScenarioText } from "./types.js";

const MARGIN = 16;
const STEP_TIMEOUT = 5000;
const SETTLE_MS = 300;
// Une page ouverte par `goto` peut compiler à la volée (next dev) : plus long qu'une étape.
const GOTO_TIMEOUT = 30_000;

export type Rect = { x: number; y: number; width: number; height: number };

export type StepContext = {
  page: Page;
  messages: Messages;
  outDir: string;
  /** Dossier des captures du scénario, relatif au rapport. */
  dir: string;
  scenario: Scenario;
  /** Pour le préfixe de langue de `goto` et `expectUrl`. */
  config: Pick<ResolvedConfig, "baseUrl" | "locales" | "localePrefix">;
  locale: string;
};

export type StepOutcome = { file?: string; capturedAt?: string; width?: number; height?: number };

/** Locator Playwright d'une cible (premier élément visible, ou `nth`). */
export function locate(page: Page, target: ScenarioTarget, messages: Messages): Locator {
  const base: Page | Locator = target.within ? locate(page, target.within, messages) : page;
  const text = (v: ScenarioText) => resolveText(v, messages);
  let loc: Locator;
  if (target.role) {
    const name = target.name === undefined ? undefined : text(target.name);
    loc = base.getByRole(
      target.role,
      name === undefined ? {} : { name, exact: typeof name === "string" },
    );
  } else if (target.testId) loc = base.getByTestId(target.testId);
  else if (target.label) loc = base.getByLabel(text(target.label));
  else if (target.text) loc = base.getByText(text(target.text));
  else loc = base.locator(target.css ?? "");
  return loc.filter({ visible: true }).nth(target.nth ?? 0);
}

const nameOf = (v: ScenarioText) =>
  typeof v === "object" && !(v instanceof RegExp) ? v.t : String(v);

export function describeTarget(target: ScenarioTarget | ScenarioTarget[]): string {
  if (Array.isArray(target)) return target.map(describeTarget).join(" + ");
  const self = target.role
    ? `${target.role}${target.name === undefined ? "" : ` "${nameOf(target.name)}"`}`
    : target.testId
      ? `[data-testid=${target.testId}]`
      : target.label
        ? `field "${nameOf(target.label)}"`
        : target.text
          ? `text "${nameOf(target.text)}"`
          : String(target.css);
  const nth = target.nth ? ` #${target.nth + 1}` : "";
  return `${self}${nth}${target.within ? ` in ${describeTarget(target.within)}` : ""}`;
}

export function stepLabel(step: ScenarioStep): string {
  const target = "target" in step && step.target ? ` ${describeTarget(step.target)}` : "";
  if (step.action === "capture") return `capture "${step.name}"${target}`;
  if (step.action === "fill") return `fill "${step.value}" in${target}`;
  if (step.action === "press") return `press ${step.key}${target ? ` in${target}` : ""}`;
  if (step.action === "wait") return `wait ${step.ms} ms`;
  if (step.action === "expectText")
    return `expectText "${nameOf(step.text)}"${target ? ` in${target}` : ""}`;
  if (step.action === "expectUrl") return `expectUrl ${String(step.path)}`;
  if (step.action === "goto") return `goto ${step.path}`;
  return `${step.action}${target}`;
}

/** Refuse un clic ou une touche sur un libellé destructif ou un envoi non déclaré. */
async function checkSafe(loc: Locator, step: ScenarioStep): Promise<void> {
  const info = await loc.evaluate((el) => {
    const field = el as HTMLInputElement;
    return {
      label: [
        el instanceof HTMLElement ? el.innerText : el.textContent,
        el.getAttribute("aria-label"),
        el.getAttribute("title"),
        field.value,
      ]
        .filter(Boolean)
        .join(" ")
        .slice(0, 120),
      // Un bouton sans type vaut "submit" même hors formulaire : seul un bouton relié à un form envoie.
      submit:
        (el.tagName === "BUTTON" || el.tagName === "INPUT") &&
        field.type === "submit" &&
        Boolean(field.form),
      inForm: Boolean(el.closest("form")),
    };
  });
  if (DANGER_RE.test(info.label)) throw new Error(`refused: destructive label "${info.label}"`);
  const sends = info.submit || (step.action === "press" && step.key === "Enter" && info.inForm);
  const declared = "submit" in step && step.submit === "validation";
  if (sends && !declared) throw new Error('refused: form submit without submit: "validation"');
}

const settle = (page: Page) =>
  page
    .waitForTimeout(SETTLE_MS)
    .then(() =>
      page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    )
    .catch(() => undefined);

/**
 * Cadre autour des boîtes, marge comprise, borné à l'écran. `height` : hauteur fixe centrée,
 * pour garder le même cadre d'une capture à l'autre (modale qui grandit avec une erreur).
 */
export function fitClip(
  rects: Rect[],
  viewport: { width: number; height: number },
  height?: number,
): Rect {
  if (!rects.length) throw new Error("no target on screen");
  const x1 = Math.max(0, Math.min(...rects.map((r) => r.x)) - MARGIN);
  let y1 = Math.max(0, Math.min(...rects.map((r) => r.y)) - MARGIN);
  const x2 = Math.min(viewport.width, Math.max(...rects.map((r) => r.x + r.width)) + MARGIN);
  let y2 = Math.min(viewport.height, Math.max(...rects.map((r) => r.y + r.height)) + MARGIN);
  if (height && y2 - y1 < height) {
    const center = (y1 + y2) / 2;
    y1 = Math.max(0, center - height / 2);
    y2 = Math.min(viewport.height, y1 + height);
    y1 = Math.max(0, y2 - height);
  }
  if (x2 - x1 < 2 || y2 - y1 < 2) throw new Error("target is off screen");
  return {
    x: Math.floor(x1),
    y: Math.floor(y1),
    width: Math.ceil(x2 - x1),
    height: Math.ceil(y2 - y1),
  };
}

async function clipFor(
  page: Page,
  targets: ScenarioTarget[],
  messages: Messages,
  height?: number,
): Promise<Rect> {
  const rects: Rect[] = [];
  for (const [i, target] of targets.entries()) {
    const loc = locate(page, target, messages);
    if (i === 0) await loc.scrollIntoViewIfNeeded({ timeout: STEP_TIMEOUT }).catch(() => undefined);
    const box = await loc
      .boundingBox({ timeout: target.optional ? 500 : STEP_TIMEOUT })
      .catch(() => null);
    if (box) rects.push(box);
    else if (!target.optional) throw new Error(`target not found: ${describeTarget(target)}`);
  }
  return fitClip(rects, page.viewportSize() ?? { width: 1280, height: 720 }, height);
}

async function moveAway(page: Page) {
  const viewport = page.viewportSize();
  if (viewport) await page.mouse.move(viewport.width - 1, viewport.height - 1);
}

/** Joue une étape. Une erreur arrête le scénario. */
export async function runStep(ctx: StepContext, step: ScenarioStep): Promise<StepOutcome> {
  const { page, messages } = ctx;
  const opts = { timeout: STEP_TIMEOUT };
  const target =
    "target" in step && step.target && !Array.isArray(step.target)
      ? locate(page, step.target, messages)
      : null;
  const loc = () => {
    if (!target) throw new Error("target is required");
    return target;
  };
  switch (step.action) {
    case "click":
    case "rightclick":
      await loc().waitFor({ state: "visible", ...opts });
      await checkSafe(loc(), step);
      await loc().click({ ...opts, button: step.action === "rightclick" ? "right" : "left" });
      break;
    case "hover":
      await loc().hover(opts);
      break;
    case "fill":
      await loc().fill(step.value, opts);
      break;
    case "press":
      if (target) {
        await target.waitFor({ state: "visible", ...opts });
        await checkSafe(target, step);
        await target.press(step.key, opts);
      } else await page.keyboard.press(step.key);
      break;
    case "expect":
      await loc().waitFor({ state: "visible", ...opts });
      return {};
    case "expectText": {
      const base: Page | Locator = target ?? page;
      const text = resolveText(step.text, messages);
      await base
        .getByText(text)
        .filter({ visible: true })
        .first()
        .waitFor({ state: "visible", ...opts })
        .catch(() => {
          throw new Error(`text not found: "${String(text)}"`);
        });
      return {};
    }
    case "expectUrl": {
      const { config, locale } = ctx;
      await page
        .waitForURL((url) => pathMatches(url.pathname, step.path, locale, config), opts)
        .catch(() => {
          const want =
            step.path instanceof RegExp
              ? String(step.path)
              : localizedPath(step.path, locale, config);
          throw new Error(`expected path ${want}, got ${new URL(page.url()).pathname}`);
        });
      return {};
    }
    case "goto": {
      // Garde en double de la validation : sans `navigate`, aucune page ne s'ouvre.
      if (!ctx.scenario.navigate) throw new Error("goto needs navigate: true");
      const { config, locale } = ctx;
      await page.goto(localeUrl(config.baseUrl, locale, step.path, config), {
        waitUntil: "domcontentloaded",
        timeout: GOTO_TIMEOUT,
      });
      await page.waitForLoadState("networkidle", opts).catch(() => undefined);
      break;
    }
    case "wait":
      await page.waitForTimeout(step.ms);
      return {};
    case "capture": {
      // Pointeur retiré : sinon le survol du dernier élément cliqué change la capture.
      if (!step.keepPointer) await moveAway(page);
      await settle(page);
      const targets = step.target ? [step.target].flat() : [];
      const clip = targets.length ? await clipFor(page, targets, messages, step.height) : undefined;
      const file = path.join(ctx.dir, `${ctx.scenario.name}-${step.name}.png`);
      const target = path.join(ctx.outDir, file);
      mkdirSync(path.dirname(target), { recursive: true });
      const png = await page.screenshot({
        clip,
        fullPage: !clip && step.fullPage === true,
        animations: "disabled",
        timeout: 15_000,
      });
      // Scénario repris : la galerie montre peut-être ce fichier, jamais écrit à moitié.
      writeFileSync(`${target}.tmp`, png);
      renameSync(`${target}.tmp`, target);
      // Taille CSS : la galerie et le canevas affichent la capture sans la déformer.
      const scale = await page.evaluate(() => window.devicePixelRatio).catch(() => 1);
      const size = readPngSize(target);
      const shot = { file, capturedAt: new Date().toISOString() };
      return size
        ? { ...shot, width: Math.round(size.width / scale), height: Math.round(size.height / scale) }
        : shot;
    }
    default:
      throw new Error(`unknown action: ${(step as { action: string }).action}`);
  }
  await settle(page);
  return {};
}
