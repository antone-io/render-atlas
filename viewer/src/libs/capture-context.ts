/**
 * Contexte copié depuis le menu d'une capture (canevas, Pages, States, Scenarios). Même format texte que Render Picker
 * (`src/core/format.ts` : un préfixe, puis une ligne `Clé: valeur` par champ, champ absent omis),
 * pour qu'un agent lise de la même façon un élément de page et une capture du rapport.
 * Fonctions pures, sans import : testées par Vitest depuis la racine du dépôt.
 */

/** Préfixe du texte copié (Render Picker : `[renderPicker]`). */
export const CONTEXT_PREFIX = "[renderAtlas]";

/** Ce que le rapport sait d'une capture. */
export type CaptureContext = {
  kind: "page" | "state" | "scenario";
  /** Route canonique (`/projects/[id]`). */
  route: string;
  url: string;
  locale: string;
  viewport: string;
  /** Chemin du PNG, relatif au dossier du rapport ; null sans image. */
  file: string | null;
  /** Nom de l'état (`Hover`). */
  state?: string;
  /** Titre et nom technique du scénario, nom de l'étape. */
  scenario?: string;
  scenarioName?: string;
  step?: string;
  /** `data-component` de l'élément (états). */
  component?: string;
  /** Iframe de l'élément (URL ou nom) ; absent pour la page elle-même. */
  frame?: string;
  label?: string;
  text?: string;
  /** Bouton qui ouvre cette fenêtre. */
  openedBy?: string;
  status?: string;
  /** Réponses simulées reçues par la page : ses données ne viennent pas toutes de la base. */
  mocks?: string[];
  warnings?: string[];
};

/** Type de capture lisible : page, état + nom, scénario + étape. */
export function captureKind(ctx: CaptureContext): string {
  if (ctx.kind === "state")
    return ctx.state ? `Interaction state · ${ctx.state}` : "Interaction state";
  if (ctx.kind === "scenario")
    return ["Scenario", ctx.scenario, ctx.step].filter(Boolean).join(" · ");
  return "Full page";
}

/** Dossier du rapport sur le disque, lu sur l'URL de la page (file:// seulement), sinon null. */
export function reportDirFromUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "file:") return null;
  const dir = decodeURIComponent(url.pathname).replace(/\/[^/]*$/, "");
  return dir || "/";
}

/** Chemin absolu du PNG si le dossier du rapport est connu, sinon chemin relatif. */
export function imagePath(file: string, reportDir: string | null): string {
  return reportDir ? `${reportDir.replace(/\/$/, "")}/${file}` : file;
}

/**
 * Texte copié par « Copy context ». Ordre de Render Picker : `Page:` en tête, le composant
 * (`React:`) en dernier. `Image:` relatif au rapport, `File:` absolu quand il est connu.
 */
export function formatCaptureContext(ctx: CaptureContext, reportDir: string | null = null): string {
  const line = (key: string, value: string | null | undefined) =>
    value ? [`${key}: ${value}`] : [];
  const warnings = (ctx.warnings ?? []).filter(Boolean);
  return [
    CONTEXT_PREFIX,
    ...line("Page", ctx.route),
    ...line("URL", ctx.url),
    ...line("Locale", ctx.locale),
    ...line("Viewport", ctx.viewport),
    ...line("Capture", captureKind(ctx)),
    ...line("Scenario name", ctx.kind === "scenario" ? ctx.scenarioName : undefined),
    ...line("Frame", ctx.frame),
    ...line("Image", ctx.file),
    ...line("File", ctx.file && reportDir ? imagePath(ctx.file, reportDir) : undefined),
    ...line("Label", ctx.label),
    ...line("Text", ctx.text),
    ...line("Opened by", ctx.openedBy),
    ...line("Status", ctx.status),
    ...line("Mocked responses", ctx.mocks?.join(", ")),
    ...line("Warnings", warnings.join(" · ")),
    ...line("React", ctx.component),
  ].join("\n");
}

/** Plusieurs captures : un bloc par capture, séparés par une ligne vide, sans doublon. */
export function formatCaptureContexts(
  contexts: readonly CaptureContext[],
  reportDir: string | null = null,
): string {
  return [...new Set(contexts.map((ctx) => formatCaptureContext(ctx, reportDir)))].join("\n\n");
}

// Constructeurs partagés : le canevas et les vues Pages, States, Scenarios copient le même texte.

/** Page du rapport (`summary.json`), forme minimale. */
type PageLike = {
  route: string;
  url: string;
  locale: string;
  viewport: string;
  file: string | null;
  mocks?: string[];
  warnings?: string[];
  error?: string;
  ok?: boolean;
  status?: number;
  loading?: boolean;
};

/** Statut lisible d'une page : `ok (HTTP 200)`, `failed (HTTP 500), loading still visible`. */
export function pageStatus(p: Pick<PageLike, "ok" | "status" | "loading">): string | undefined {
  if (p.ok === undefined) return undefined;
  const http = p.status ? ` (HTTP ${p.status})` : "";
  return `${p.ok ? "ok" : "failed"}${http}${p.loading ? ", loading still visible" : ""}`;
}

/** Contexte d'une capture pleine page. */
export function pageContext(p: PageLike): CaptureContext {
  const notes = [...(p.warnings ?? []), p.error].filter((n): n is string => Boolean(n));
  return {
    kind: "page",
    route: p.route,
    locale: p.locale,
    viewport: p.viewport,
    url: p.url,
    file: p.file ?? null,
    status: pageStatus(p),
    mocks: p.mocks,
    warnings: notes,
  };
}

/** Scénario (`scenarios.json`), forme minimale. */
type ScenarioLike = {
  route: string;
  url?: string;
  locale: string;
  viewport: string;
  title: string;
  name: string;
  status: string;
  mocks?: string[];
  warnings?: string[];
  error?: string;
};

/** Étape capturée d'un scénario. */
type StepLike = { name?: string; label?: string; status?: string; file: string };

/** Contexte d'une étape de scénario. */
export function scenarioContext(sc: ScenarioLike, st: StepLike): CaptureContext {
  const step = st.name || st.label || "";
  return {
    kind: "scenario",
    route: sc.route,
    locale: sc.locale,
    viewport: sc.viewport,
    url: sc.url ?? "",
    file: st.file,
    scenario: sc.title,
    scenarioName: sc.name,
    step,
    label: st.label && st.label !== step ? st.label : undefined,
    status: st.status ?? sc.status,
    mocks: sc.mocks,
    warnings: [...(sc.warnings ?? []), ...(sc.error ? [sc.error] : [])],
  };
}

/** Élément de `states.json`, forme minimale. */
type StateItemLike = {
  label: string;
  component: string;
  text?: string;
  locale: string;
  viewport: string;
  page: { route: string; url?: string };
  frame?: string;
  shownBy?: { text: string };
  states?: { popup?: unknown };
};

/** Un état d'un élément : image, « pas de changement » ou note. */
type StateShotLike = { file?: string | null; same?: boolean; note?: string };

/** Contexte d'un état d'interaction. `name` : nom lisible de l'état (`Hover`). */
export function stateContext(it: StateItemLike, name: string, s: StateShotLike): CaptureContext {
  return {
    kind: "state",
    route: it.page.route,
    locale: it.locale,
    viewport: it.viewport,
    url: it.page.url ?? "",
    file: s.file ?? null,
    state: name,
    component: it.component,
    frame: it.frame,
    label: it.label,
    text: it.text,
    openedBy: it.states?.popup ? it.shownBy?.text : undefined,
    warnings: s.note ? [s.note] : s.same ? ["No visual change"] : [],
  };
}
