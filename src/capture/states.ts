/**
 * États d'interaction des éléments d'une page (`--states`).
 *
 * 1. États forcés, sans clic : repos, survol, focus, appuyé, via le protocole Chrome
 *    (`CSS.forcePseudoState`). Capture de l'élément seul, marge de 8 px.
 * 2. États ouverts : vrai clic sur les seuls déclencheurs `aria-haspopup` ou
 *    `aria-expanded="false"` (jamais submit, jamais une action destructive), puis Échap.
 *    Chaque item du menu ouvert devient un élément (états forcés), les sous-menus sont ouverts.
 *    Bulles d'aide : vrai survol, sans clic. Garde d'écriture des scénarios posée pendant ce temps.
 *
 * 3. Contenu montré en JS (bulle, popover, panneau sans rôle ARIA) : vrai survol de chaque élément,
 *    puis vrai clic si rien n'apparaît (éléments sûrs seulement). Les éléments apparus sont repérés
 *    par différence avec la page d'avant : déclencheur capturé avec eux, chaque contenu apparu
 *    capturé à part (une fois par type) avec ses éléments interactifs.
 *
 * Iframes : leur contenu (souvent un site tiers) est ignoré par défaut ; ce qui est posé par-dessus
 * (épingles, bulles) appartient à la page et est capturé. `frames` (config `statesFrames`) parcourt
 * aussi les iframes visibles : captures en coordonnées de la page, frame noté dans l'élément. Un
 * élément montré au survol de son parent est révélé (survol forcé des ancêtres) avant sa capture.
 *
 * Un exemplaire par type d'élément et par écran : un type déjà capturé sur une autre page est
 * seulement noté (« vu aussi sur »).
 *
 * 4. Cases, radios et interrupteurs cochés : vrai clic, puis second clic pour remettre. Seulement à la
 *    demande (`refresh --variants checked`) : `--states` ne change aucun réglage. Cachés derrière un
 *    mode (« Sélectionner ») : le bouton qui les montre est cherché par essai, puis la page rechargée.
 *
 * 5. Fenêtres (`popup`) : vrai clic sur chaque bouton sûr et sur les lignes de menu, seulement à la
 *    demande (`states/popup.ts`).
 *
 * 6. Déclencheurs d'un type déjà vu mais au texte différent (« Nouveau lien » après « Ajouter un
 *    breakpoint ») : pas d'états forcés, seulement un clic, une fois par texte, langue et écran sur
 *    le run ; ce qu'ils ouvrent est capturé s'il est nouveau (`shownBy` note le déclencheur).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import type { Frame, Page } from "playwright";

import { writeJson } from "../report/read-report.js";
import type { StatesItem, StatesJson, VariantKey } from "../report/states-types.js";
import type { StatesNote } from "../report/types.js";
import { personaDir, type Job } from "./jobs.js";
import { installMocks, type PageMocks } from "./mocks/install.js";
import { collectElements, type CollectArgs, type Collected } from "./states/collect.js";
import { installWriteGuard } from "./scenarios/guard.js";
import { ATTR, frameBox, frameScopes } from "./states/dom.js";
import {
  forcedKeys,
  forcedStates,
  openState,
  tooltipState,
  type StatesContext,
  type Target,
} from "./states/interact.js";
import { enterMode, hiddenToggles, MODE_TRIES, modeOpeners, TOGGLES } from "./states/mode.js";
import { popupStates } from "./states/popup.js";
import { checkedState, probeState, readStorage, writeStorage } from "./states/probe.js";
import {
  itemId,
  pageRef,
  recordPage,
  registerElement,
  storeFor,
  takeStates,
} from "./states/store.js";

export type StatesSettings = {
  /** Nombre max d'éléments nouveaux par page. */
  max: number;
  timeoutMs: number;
  /** Seulement ces états (`refresh --variants`), et les éléments qui en ont un. Défaut : tous. */
  only?: VariantKey[];
  /** En plus de `--states` : variantes à la demande que cette page montre déjà. */
  also?: VariantKey[];
  /** Recharge la page dans l'état de la capture (après un menu ouvert, par exemple). */
  reload: () => Promise<void>;
  /** Sélecteurs ignorés (config `ignore`). */
  ignore: string[];
  /** Attribut qui porte le nom du composant (config `componentAttribute`). */
  componentAttribute: string;
  /** Écritures permises malgré la garde (config `allowWrites` : rafraîchissement de session…). */
  allowWrites?: string[];
  /** Réponses simulées de la route (config `mocks`). */
  mocks?: PageMocks;
  /** Parcourt aussi les iframes visibles (config `statesFrames`). Défaut : la page seule. */
  frames?: boolean;
  /** Étape en cours, pour le log en direct (une page peut prendre deux minutes). */
  progress?: (message: string) => void;
};

// Libellés qui annoncent une action destructive : jamais cliqués.
const DANGER_RE =
  /supprim|delete|retir|remove|d[ée]connect|disconnect|log[ -]?out|sign[ -]?out|quitter|\bleave\b|\bquit\b|archiv|bann|r[ée]voq|revoke|vider|empty trash|effacer|\berase|destroy/i;

/** En plus, pour la recherche des fenêtres : corbeille en icône seule, téléchargement. */
const RISKY_RE = new RegExp(
  `${DANGER_RE.source}|\\btrash|corbeille|poubelle|t[ée]l[ée]charg|download`,
  "i",
);
/** Variantes que `--states` seul ne prend pas. */
export const ON_DEMAND: VariantKey[] = ["checked", "popup"];
/** Boutons d'un même type essayés pour chercher les fenêtres (barre de boutons en icône). */
const POPUP_VARIANTS = 30;

/**
 * La page a-t-elle une case, une radio ou un interrupteur que la variante `checked` peut prendre ?
 * Lu dans la page : le code dit seulement ce qui pourrait s'afficher. Une case cachée derrière un
 * mode compte, sans clic ici : la garde d'écriture n'est pas posée.
 */
export async function hasToggles(
  page: Page,
  { ignore, componentAttribute }: Pick<StatesSettings, "ignore" | "componentAttribute">,
): Promise<boolean> {
  // Recherche rapide d'abord : la collecte lit le style de toute la page.
  if (!(await page.locator(TOGGLES).count())) return false;
  const found = await page.evaluate(collectElements, {
    attr: ATTR,
    dangerSource: DANGER_RE.source,
    ignore,
    componentAttribute,
  });
  if (found.some((el) => el.checkable)) return true;
  return (await hiddenToggles(page, { dangerSource: DANGER_RE.source, ignore })) > 0;
}

const blur = (page: Page) =>
  page
    .evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
    .catch(() => undefined);

/** Frame noté dans l'élément : son URL, sinon (about:blank, srcdoc) son nom ou id. */
export const frameLabel = (frame: Pick<Frame, "url" | "name">) => {
  const url = frame.url();
  return (!url || url.startsWith("about:") ? frame.name() : url) || "iframe";
};

/** Un état à montrer en plus du repos, un contenu apparu, ou la raison d'un état forcé manqué. */
const hasVariant = ({ entry, el }: Target, forced: boolean) =>
  Boolean(entry.shownBy || (forced && entry.error)) ||
  Object.entries(entry.states).some(
    ([key, shot]) => key !== "rest" && (shot.file || shot.same || el.openable),
  );

/** États d'interaction des éléments d'une page déjà prête (après sa capture pleine page). */
export async function captureStates(
  page: Page,
  job: Job,
  outDir: string,
  settings: StatesSettings,
): Promise<StatesNote> {
  const started = Date.now();
  const deadline = started + settings.timeoutMs;
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("states: page has no viewport");
  const store = storeFor(outDir);
  const cdp = await page.context().newCDPSession(page);
  const scopes = frameScopes(page, page.context(), cdp);
  const args = {
    attr: ATTR,
    dangerSource: DANGER_RE.source,
    ignore: settings.ignore,
    componentAttribute: settings.componentAttribute,
    preferUnchecked: [...(settings.only ?? []), ...(settings.also ?? [])].includes("checked"),
  };
  const collectIn = (frame: Frame, attr: string, more: Partial<CollectArgs> = {}) =>
    frame.evaluate(collectElements, { ...args, ...more, attr });
  const { only } = settings;
  // `checked` clique sur des réglages, `popup` sur tous les boutons : seulement à la demande.
  const wants = (key: VariantKey) =>
    only ? only.includes(key) : !ON_DEMAND.includes(key) || Boolean(settings.also?.includes(key));
  const forced = forcedKeys(wants);
  /** Peut avoir un des états demandés. */
  const relevant = (el: Collected) =>
    forced.length > 0 ||
    (wants("checked") && Boolean(el.checkable)) ||
    (wants("open") && (el.openable || Boolean(el.probeClick))) ||
    (wants("tooltip") && (el.tooltip || (!el.openable && !el.isField)));
  /**
   * États demandés : un déclencheur du même type qu'un autre bouton (« Actions » après « Cancel ») a
   * sa propre entrée, sinon son menu ou sa bulle ne se verrait nulle part.
   */
  const ownEntry = (el: Collected) =>
    Boolean(only && el.variant) &&
    ((wants("open") && el.openable) || (wants("tooltip") && el.tooltip));
  /**
   * Éléments de la page puis de ses iframes visibles (même origine ou non), avec leur frame. Un type
   * vu dans plusieurs documents garde son premier exemplaire et cumule ses occurrences.
   */
  const collectPage = async () => {
    const byKey = new Map<string, { el: Collected; frame: Frame }>();
    const variants: Array<{ el: Collected; frame: Frame }> = [];
    for (const frame of settings.frames ? page.frames() : [page.mainFrame()]) {
      if (frame.isDetached()) continue;
      // Iframe cachée, hors de la fenêtre ou minuscule (pixel de suivi) : ignorée.
      const box = frame === page.mainFrame() ? true : await frameBox(frame, viewport);
      if (!box || (box !== true && (box.visible.width < 20 || box.visible.height < 20))) continue;
      for (const found of await collectIn(frame, ATTR).catch((): Collected[] => [])) {
        const el = ownEntry(found)
          ? {
              ...found,
              key: `${found.key}|${found.text.toLowerCase()}`,
              variant: undefined,
              occurrences: 1,
            }
          : found;
        if (el.variant) {
          variants.push({ el, frame });
          continue;
        }
        const first = byKey.get(el.key);
        if (first) first.el.occurrences += el.occurrences;
        else byKey.set(el.key, { el, frame });
      }
    }
    return { main: [...byKey.values()], variants };
  };
  let latest: Awaited<ReturnType<typeof collectPage>> = { main: [], variants: [] };
  const mine: Target[] = [];
  const openKey = (el: Collected) =>
    `${only ? `${job.routeKey}|` : ""}${job.persona ?? ""}|${job.locale}|${job.viewport}|${el.key}|${el.text.toLowerCase()}`;
  const stats = { found: 0, duplicates: 0, truncated: false };
  const register = (el: Collected, frame: Frame) => {
    stats.found++;
    const verdict = registerElement(
      store,
      job,
      el,
      mine.length >= settings.max || Date.now() > deadline,
      Boolean(only),
    );
    if (verdict.kind === "seen") stats.duplicates++;
    if (verdict.kind === "skipped") stats.truncated = true;
    if (verdict.kind !== "new") return null;
    if (frame !== page.mainFrame()) verdict.entry.frame = frameLabel(frame);
    mine.push({ entry: verdict.entry, el, frame });
    return verdict.entry;
  };
  const ctx: StatesContext = {
    page,
    viewport,
    density: await page.evaluate(() => window.devicePixelRatio).catch(() => 1),
    outDir,
    dir: path.posix.join("states", ...personaDir(job), job.locale, job.viewport, job.routeKey),
    scopes,
    collect: collectIn,
    register,
    wants,
    ignore: settings.ignore,
    componentAttribute: settings.componentAttribute,
    async remark() {
      await blur(page);
      // Page rechargée : nouveaux frames, nouvelles sessions.
      if (mine.some((t) => t.frame.isDetached())) await scopes.reset();
      latest = await collectPage();
      const byKey = new Map(latest.main.map((found) => [found.el.key, found]));
      for (const target of mine) {
        const found = byKey.get(target.entry.key);
        target.el = found?.el ?? { ...target.el, id: "absent" };
        if (found) target.frame = found.frame;
      }
    },
  };
  /** Page rechargée, marqueurs reposés par type. */
  const restart = async () => {
    await settings.reload();
    await scopes.reset();
    await ctx.remark();
  };
  const blocked: string[] = [];
  // Clics des menus et sous-menus : aucune écriture ne part (même garde que les scénarios).
  const allowWrites = settings.allowWrites ?? [];
  const unguard = await installWriteGuard(page, blocked, allowWrites);
  // Après la garde : une écriture simulée répond, sans partir au serveur.
  const { mocks } = settings;
  const unmock =
    mocks && (await installMocks(page, [mocks.layer], mocks, { blocked, allowWrites }));
  try {
    await scopes.enableMain();
    await page.mouse.move(viewport.width - 1, viewport.height - 1);
    // Champ en autofocus : le repos ne doit pas montrer le focus.
    await blur(page);
    latest = await collectPage();
    const say = settings.progress ?? (() => undefined);
    say(`states: ${latest.main.length} elements found`);
    let forcedCount = 0;
    const takeForced = async (el: Collected, frame: Frame) => {
      if (!register(el, frame)) return;
      say(`states: element ${++forcedCount} (${forced.join(", ") || "rest"})`);
      const target = mine.at(-1)!;
      // Nœud perdu en cours de route (DOM remplacé) : un second essai après remarquage.
      await forcedStates(ctx, target).catch(async () => {
        await ctx.remark();
        await forcedStates(ctx, target).catch((error: Error) => {
          target.entry.error = error.message.split("\n")[0];
        });
      });
    };
    for (const { el, frame } of latest.main) if (relevant(el)) await takeForced(el, frame);
    // Survols et clics après les états forcés : ils peuvent modifier la page.
    /** `again` : remet la page après une case qui l'a changée. */
    const takeChecked = async (targets: Target[], again: () => Promise<unknown>) => {
      const checks = targets.filter((t) => t.el.checkable && !t.entry.error);
      for (const [i, target] of checks.entries()) {
        if (Date.now() > deadline) {
          stats.truncated = true;
          say("states: time limit reached");
          break;
        }
        if (target.el.id === "absent") continue;
        say(`states: checkbox ${i + 1}/${checks.length}`);
        const clean = await checkedState(ctx, target).catch(() => false);
        if (!clean) await again();
      }
    };
    /** Cases cachées derrière un mode : cherche le bouton qui les montre, les coche, recharge. */
    const takeHidden = async () => {
      const main = page.mainFrame();
      const count = () => hiddenToggles(main, args).catch(() => 0);
      const hidden = await count();
      if (!hidden) return;
      const nameOf = (el: Collected) => `${el.key}|${el.text.toLowerCase()}`;
      const tried = new Set<string>();
      const openers = () =>
        modeOpeners([...latest.main, ...latest.variants]).filter(
          ({ el, frame }) => frame === main && !tried.has(nameOf(el)),
        );
      say(`states: ${hidden} hidden checkboxes, looking for the button that shows them`);
      const storage = await readStorage(main);
      let opener: Collected | undefined;
      for (let queue = openers(); queue.length && tried.size < MODE_TRIES && !opener;) {
        if (Date.now() > deadline) {
          stats.truncated = true;
          break;
        }
        const next = queue.shift()!;
        tried.add(nameOf(next.el));
        const result = await enterMode(ctx, next).catch(() => "dirty" as const);
        if (result === "shown") opener = next.el;
        if (result !== "dirty") continue;
        await restart();
        await count();
        queue = openers();
      }
      if (!opener) return say("states: no button shows the hidden checkboxes");
      const { text, label } = opener;
      const wanted = nameOf(opener);
      say(`states: "${text || label}" shows them`);
      const known = new Set(mine.map((t) => t.entry.key));
      const from = mine.length;
      latest = await collectPage();
      for (const { el, frame } of latest.main)
        if (el.checkable && !known.has(el.key)) await takeForced(el, frame);
      await takeChecked(mine.slice(from), async () => {
        await restart();
        await count();
        const button = modeOpeners([...latest.main, ...latest.variants]).find(
          ({ el }) => nameOf(el) === wanted,
        );
        if (button && (await enterMode(ctx, button)) === "shown") await ctx.remark();
      });
      // Le mode peut être gardé par la page : stockage remis avant le rechargement.
      if ((await readStorage(main)) !== storage) await writeStorage(main, storage);
      await restart();
    };
    if (wants("checked")) {
      await takeChecked([...mine], restart);
      await takeHidden();
      if (!mine.some((t) => t.entry.states.checked))
        say("states: no checkbox, radio button or switch to check on this page");
    }
    const tooltips = wants("tooltip") ? mine.filter((t) => t.el.tooltip) : [];
    if (tooltips.length) say(`states: ${tooltips.length} tooltips`);
    for (const target of tooltips) {
      if (Date.now() > deadline) break;
      await tooltipState(ctx, target).catch(() => undefined);
    }
    // Contenu montré en JS : éléments répétés (épingles, cartes) et cliquables d'abord, puis les autres.
    const rank = (t: Target) => (t.el.clickable ? 0 : t.el.occurrences > 1 ? 1 : 2);
    const probes = (wants("tooltip") || wants("open") ? mine : [])
      .filter(
        (t) => !t.el.openable && !t.el.isField && !t.entry.states.tooltip?.file && !t.entry.error,
      )
      .sort((a, b) => rank(a) - rank(b));
    for (const [i, target] of probes.entries()) {
      if (Date.now() > deadline) {
        stats.truncated = true;
        say("states: time limit reached");
        break;
      }
      if (target.el.id === "absent") continue;
      say(`states: click ${i + 1}/${probes.length}`);
      if (target.el.probeClick) store.opened.add(openKey(target.el));
      const clean = await probeState(ctx, target).catch(() => false);
      if (!clean) await restart();
    }
    // Copie : les items des menus ouverts s'ajoutent à `mine` pendant la boucle.
    const menus = wants("open") ? mine.filter((t) => t.el.openable) : [];
    for (const [i, target] of menus.entries()) {
      if (Date.now() > deadline) {
        stats.truncated = true;
        say("states: time limit reached");
        break;
      }
      if (target.el.id === "absent") continue;
      say(`states: menu ${i + 1}/${menus.length}`);
      store.opened.add(openKey(target.el));
      const clean = await openState(ctx, target).catch((error: Error) => {
        target.entry.states.open ??= {
          note: `error: ${error.message.split("\n")[0]?.slice(0, 160)}`,
        };
        return false;
      });
      // Menu resté ouvert ou navigation.
      if (!clean) await restart();
    }
    // Déclencheurs d'un type déjà vu, au texte jamais ouvert : variantes de la page et premiers
    // exemplaires d'un type capturé ailleurs. Liste refaite après un rechargement (marqueurs neufs).
    const pending = () =>
      [
        ...latest.main.filter(({ el }) => !mine.some((t) => t.entry.key === el.key)),
        ...latest.variants,
      ].filter(
        ({ el }) =>
          (el.openable || el.probeClick) &&
          !el.isField &&
          el.text &&
          !store.opened.has(openKey(el)),
      );
    for (let queue = wants("open") ? pending() : []; queue.length;) {
      if (Date.now() > deadline || mine.length >= settings.max) {
        stats.truncated = true;
        break;
      }
      const { el, frame } = queue.shift()!;
      store.opened.add(openKey(el));
      // Entrée de travail, jamais enregistrée : seul le contenu ouvert entre dans states.json.
      const scratch: StatesItem = {
        key: el.key,
        file: "variant",
        label: el.label,
        component: el.component,
        text: el.text,
        locale: job.locale,
        viewport: job.viewport,
        ...(job.persona ? { persona: job.persona } : {}),
        page: pageRef(job),
        occurrences: 1,
        alsoOn: [],
        states: {},
      };
      const clean = await probeState(ctx, { entry: scratch, el, frame }, true).catch(() => false);
      if (!clean) {
        await restart();
        queue = pending();
      }
    }
    // En dernier : ses rechargements effacent les marqueurs, et son délai est à part.
    if (wants("popup")) {
      const many = { riskySource: RISKY_RE.source, variants: POPUP_VARIANTS };
      const popups = await popupStates({
        ctx: { ...ctx, collect: (frame, attr) => collectIn(frame, attr, many) },
        collect: (attr) => collectIn(page.mainFrame(), attr, many),
        reload: settings.reload,
        claim: (el) => {
          // Par page : la fenêtre d'une page ne manque pas à une autre refaite en même temps.
          const key = `popup|${job.routeKey}|${openKey(el)}`;
          return !store.opened.has(key) && Boolean(store.opened.add(key));
        },
        deadline: Date.now() + settings.timeoutMs,
        max: settings.max,
        say,
      });
      if (popups.truncated) stats.truncated = true;
      if (!popups.popups) say("states: no new pop-up on this page");
      if (blocked.length) {
        const kinds = [...new Set(blocked)];
        const more = kinds.length > 5 ? `, ${kinds.length - 5} more` : "";
        say(`states: ${blocked.length} writes blocked (${kinds.slice(0, 5).join(", ")}${more})`);
      }
    }
  } finally {
    await unmock?.();
    await unguard();
    await scopes.detach();
    await cdp.detach().catch(() => undefined);
  }
  // États choisis : un élément qui n'en a aucun (désactivé, sans bulle) n'entre pas dans le rapport.
  const empty = only ? mine.filter((t) => !hasVariant(t, forced.length > 0)) : [];
  for (const { entry } of empty) store.items.delete(itemId(entry));
  const captured = mine.length - empty.length;
  const ms = Date.now() - started;
  recordPage(store, {
    ...pageRef(job),
    locale: job.locale,
    viewport: job.viewport,
    ...(job.persona ? { persona: job.persona } : {}),
    ...stats,
    captured,
    ms,
  });
  return { captured, duplicates: stats.duplicates, truncated: stats.truncated, ms };
}

/** Réunit les états de toutes les pages du rapport dans `states.json` et rend son contenu. */
export function writeStatesJson(outDir: string): StatesJson {
  const data = takeStates(outDir);
  mkdirSync(outDir, { recursive: true });
  writeJson(path.join(outDir, "states.json"), data);
  return data;
}
