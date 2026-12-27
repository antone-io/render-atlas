/**
 * Fenêtres ouvertes par un bouton (variante `popup`). Rien dans la page ne les annonce : chaque bouton
 * sûr est cliqué, puis la page est regardée. Une ligne de menu peut aussi en ouvrir une : le menu est
 * rouvert pour chaque ligne. Garde d'écriture posée par l'appelant.
 */
import type { BrowserContext, Page, Request, Route } from "playwright";

import type { Collected } from "./collect.js";
import { DIALOG_SELECTOR, markCloser, scanDialogs, type DialogInfo } from "./dialog.js";
import { ATTR, selectorOf, settle } from "./dom.js";
import {
  away,
  clipIn,
  ITEM_ATTR,
  navigated,
  noop,
  PANEL_MARGIN,
  reveal,
  shot,
  writeShot,
  type StatesContext,
} from "./interact.js";
import { quiet, readStorage, scan, writeStorage } from "./probe.js";
import { fileKey } from "./store.js";

const BEFORE = "data-atlas-dialog-before";
const FOUND = "data-atlas-dialog";
const CLOSER = "data-atlas-dialog-close";

/** Attente d'une fenêtre dont le code ou les données arrivent après le clic. */
const LOAD_MAX_MS = 5000;
const POLL_MS = 100;
/** Fermeture animée. */
const CLOSE_MS = 800;
/** Hauteur maximale d'une fenêtre dépliée, en pixels CSS. */
const MAX_HEIGHT = 4000;

/** Cookie de session : le remettre à une valeur d'avant pourrait fermer la session. */
const SESSION_COOKIE = /token|sess|auth|csrf|xsrf|jwt|sid\b/i;

/** Un essai : un bouton de la page, ou une ligne du menu qu'il ouvre. */
type Try = { trigger: Collected; row?: string };

export type PopupInput = {
  ctx: StatesContext;
  /** Boutons de la page, marqués `attr`. */
  collect: (attr: string) => Promise<Collected[]>;
  /** Recharge la page dans l'état de la capture. */
  reload: () => Promise<void>;
  /** Vrai une seule fois par bouton (et par run). */
  claim: (el: Collected) => boolean;
  deadline: number;
  max: number;
  say: (message: string) => void;
};

const nameOf = (el: Collected) => `${el.key}|${el.text.toLowerCase()}`;

/** Vrai bouton, visible ou montré au survol, au libellé sûr, hors d'une fenêtre déjà ouverte. */
const isTrigger = (el: Collected) =>
  Boolean(el.probeClick || el.openable) &&
  !el.clickable &&
  !el.risky &&
  !el.inDialog &&
  !el.isField;

/** Lignes d'un menu ouvert qui peuvent montrer une fenêtre. */
const isRow = (el: Collected) =>
  el.label.includes("[menuitem]") && Boolean(el.probeClick) && !el.risky && Boolean(el.text);

/** Requêtes qui peuvent préparer une fenêtre (code, données), depuis le clic. */
function watchRequests(page: Page) {
  const pending = new Set<Request>();
  const add = (req: Request) => {
    if (["script", "stylesheet", "fetch", "xhr"].includes(req.resourceType())) pending.add(req);
  };
  const remove = (req: Request) => void pending.delete(req);
  page.on("request", add);
  page.on("requestfinished", remove);
  page.on("requestfailed", remove);
  return {
    busy: () => pending.size > 0,
    stop: () => {
      page.off("request", add);
      page.off("requestfinished", remove);
      page.off("requestfailed", remove);
    },
  };
}

type Cookies = Awaited<ReturnType<BrowserContext["cookies"]>>;
const settingCookies = async (page: Page): Promise<Cookies> =>
  (await page.context().cookies(page.url())).filter(
    (c) => !c.httpOnly && !SESSION_COOKIE.test(c.name),
  );
const cookieId = (c: Cookies[number]) => `${c.name}|${c.domain}|${c.path}`;

/** Remet les cookies de réglage d'avant le clic. Rend false s'ils n'avaient pas changé. */
async function restoreCookies(page: Page, before: Cookies): Promise<boolean> {
  const old = new Map(before.map((c) => [cookieId(c), c]));
  const now = new Map((await settingCookies(page)).map((c) => [cookieId(c), c]));
  const added = [...now.values()].filter((c) => !old.has(cookieId(c)));
  const changed = before.filter((c) => now.get(cookieId(c))?.value !== c.value);
  for (const { name, domain, path } of added)
    await page.context().clearCookies({ name, domain, path });
  if (changed.length) await page.context().addCookies(changed);
  return added.length + changed.length > 0;
}

/** Capture les fenêtres de la page. `truncated` : limite de nombre ou de temps atteinte. */
export async function popupStates(
  input: PopupInput,
): Promise<{ clicks: number; popups: number; truncated: boolean }> {
  const { ctx, collect, deadline, say } = input;
  const { page, viewport } = ctx;
  const frame = page.mainFrame();
  const result = { clicks: 0, popups: 0, truncated: false };

  // Un clic ne quitte jamais la page : `/logout` partirait en GET, sans passer par la garde.
  let armed = false;
  const stay = (route: Route) => {
    const req = route.request();
    const leaves = armed && req.isNavigationRequest() && req.frame() === frame;
    return (leaves && req.method() === "GET" ? route.abort("aborted") : route.fallback()).catch(
      noop,
    );
  };
  const noDownload = (download: { cancel: () => Promise<void> }) =>
    void download.cancel().catch(noop);
  const noWindow = (popup: Page) => void popup.close().catch(noop);
  /** Un autre onglet n'aurait pas la garde d'écriture : il ne s'ouvre pas. */
  const noOpen = () => page.evaluate(() => void (window.open = () => null)).catch(noop);

  const args = { selector: DIALOG_SELECTOR, before: BEFORE, found: FOUND };
  const dialogs = (mode: "mark" | "find"): Promise<DialogInfo | null> =>
    page
      .evaluate(scanDialogs, { ...args, mode, componentAttribute: ctx.componentAttribute })
      .catch(() => null);

  /** Attend la fenêtre : tout de suite, ou après son code et ses données. */
  const waitDialog = async (busy: () => boolean, left: () => boolean) => {
    const end = Date.now() + LOAD_MAX_MS;
    await quiet(frame);
    for (;;) {
      const info = await dialogs("find");
      if (info || left() || !busy() || Date.now() > end) return info;
      await page.waitForTimeout(POLL_MS);
    }
  };

  /** Contenu chargé et animation finie : deux mesures égales, sans requête. */
  const steady = async (busy: () => boolean) => {
    const end = Date.now() + LOAD_MAX_MS;
    let last = "";
    for (;;) {
      await quiet(frame);
      const info = await dialogs("find");
      const now = JSON.stringify(info);
      if (!info || (now === last && !busy()) || Date.now() > end) return info;
      last = now;
      await page.waitForTimeout(POLL_MS);
    }
  };

  /** Agrandit l'écran jusqu'à montrer toute la fenêtre, contenu qui défile compris. */
  const unfold = async (first: DialogInfo) => {
    let info = first;
    let height = viewport.height;
    for (let i = 0; i < 4; i++) {
      const wanted = Math.max(info.rect.height + 2 * PANEL_MARGIN, info.more && height + info.more);
      const next = Math.min(MAX_HEIGHT, Math.ceil(wanted));
      if (next <= height + 2) break;
      height = next;
      await page.setViewportSize({ width: viewport.width, height });
      await quiet(frame);
      const now = await dialogs("find");
      if (!now) break;
      // Liste à hauteur fixe : un écran plus haut ne la déplie pas.
      const stuck = now.more >= info.more && now.rect.height <= info.rect.height;
      info = now;
      if (stuck) break;
    }
    return { info, height };
  };

  const capture = async ({ trigger, row }: Try, seen: DialogInfo) => {
    const by = row ? `${trigger.text || trigger.label} > ${row}` : trigger.text || trigger.label;
    const entry = ctx.register(
      {
        id: FOUND,
        key: `popup|${seen.signature}`,
        label: `${seen.component} [${seen.role}]`,
        component: seen.component,
        text: seen.title,
        isField: false,
        disabled: false,
        openable: false,
        popup: false,
        tooltip: false,
        occurrences: 1,
      },
      frame,
    );
    // Même fenêtre déjà prise par un autre bouton, ou limite atteinte.
    if (!entry) return;
    entry.file = fileKey(`${row ?? trigger.text} ${seen.title}`, entry.key);
    entry.shownBy = { trigger: trigger.label, text: by, action: "click" };
    // Champ ou bouton actif à l'ouverture : son contour et sa bulle ne sont pas la fenêtre.
    const focus = await page.evaluateHandle(() => {
      const el = document.activeElement as HTMLElement | null;
      el?.blur?.();
      return el;
    });
    try {
      const { info, height } = await unfold(seen);
      const screen = { width: viewport.width, height };
      const box = { x: 0, y: 0, scale: 1, visible: { x: 0, y: 0, ...screen } };
      await settle(frame);
      const clip = clipIn([info.rect], PANEL_MARGIN, box, screen);
      if (!clip) return;
      writeShot(ctx, entry, "popup", await shot(page, clip), clip);
      result.popups++;
      say(`states: "${by}" opens "${seen.title || seen.component}"`);
    } finally {
      await page.setViewportSize(viewport);
      // Échap écouté sur la fenêtre elle-même : le focus doit y revenir.
      await focus
        .evaluate((el) => (el as HTMLElement | null)?.focus?.({ preventScroll: true }))
        .catch(noop);
      await focus.dispose().catch(noop);
    }
  };

  const blur = () =>
    page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.()).catch(noop);

  /** Contenu de la page : un clic peut changer un texte sans ajouter ni retirer d'élément. */
  const look = () =>
    frame
      .evaluate(() => {
        const { body } = document;
        return { size: body.querySelectorAll("*").length, text: body.innerText };
      })
      .catch(() => null);

  /** Nom d'un bouton. Changé par le clic (« Sélectionner » → « Supprimer ») : pas de second clic. */
  const name = (selector: string) =>
    frame
      .evaluate((selector) => {
        const el = document.querySelector(selector);
        return el && `${el.getAttribute("aria-label") ?? ""}|${el.textContent}`;
      }, selector)
      .catch(() => null);

  const gone = async () => {
    for (const end = Date.now() + CLOSE_MS; Date.now() < end;) {
      if (!(await dialogs("find"))) return true;
      await page.waitForTimeout(POLL_MS);
    }
    return false;
  };
  const close = async () => {
    await page.keyboard.press("Escape");
    if (await gone()) return true;
    if (!(await page.evaluate(markCloser, [FOUND, CLOSER] as const).catch(() => false)))
      return false;
    await page.locator(`[${CLOSER}]`).first().click({ timeout: 1500 }).catch(noop);
    return gone();
  };

  /**
   * Clique et regarde. `rows` : lignes du menu ouvert à la place d'une fenêtre. `redrawn` : page
   * revenue, avec des éléments recréés.
   */
  const attempt = async (
    one: Try,
  ): Promise<{ clean: boolean; rows: string[]; redrawn?: boolean }> => {
    const { trigger: el, row } = one;
    const trigger = selectorOf(el.id);
    const prefix = `${el.id}-p`;
    const at = { el, frame };
    const pageUrl = page.url();
    await away(ctx);
    const release = await reveal(ctx, await ctx.scopes.scopeOf(frame), frame, el).catch(() => noop);
    const net = watchRequests(page);
    const left = () => navigated(page, pageUrl, at);
    let rows: string[] = [];
    let redrawn = false;
    try {
      await dialogs("mark");
      await scan(ctx, frame, "snapshot", trigger, prefix);
      const storage = await readStorage(frame);
      const cookies = await settingCookies(page);
      const press = (selector: string) =>
        page
          .locator(selector)
          .first()
          .click({ timeout: 1500 })
          .then(() => true)
          .catch(() => false);
      const before = await name(trigger);
      const start = await look();
      result.clicks++;
      armed = true;
      // Bouton couvert (fenêtre ouverte au chargement, voile) : pas cliqué.
      if (!(await press(trigger))) return { clean: true, rows };
      let info = await waitDialog(net.busy, left);
      if (!info && el.openable && !left()) {
        const items = (await ctx.collect(frame, ITEM_ATTR)).filter(isRow);
        rows = [...new Set(items.map((item) => item.text))];
        const item = items.find(({ text }) => text === row);
        if (item) {
          if (!(await press(`[${ITEM_ATTR}="${item.id}"]`))) return { clean: false, rows: [] };
          info = await waitDialog(net.busy, left);
        }
      }
      if (left()) return { clean: false, rows };
      let clean = true;
      if (info) {
        await away(ctx);
        const ready = await steady(net.busy);
        if (ready) await capture(one, ready);
        clean = await close();
      }
      if (clean) {
        const isBack = async () =>
          !(await scan(ctx, frame, "scan", trigger, prefix)).changed &&
          (await look())?.text === start?.text;
        let back = await isBack();
        // Menu ou panneau resté ouvert, ou animation de fermeture.
        for (let i = 0; i < 3 && !back; i++) {
          if (!i) await page.keyboard.press("Escape");
          else {
            // Bulle du bouton, montrée par la souris ou le focus revenu.
            await blur();
            await away(ctx);
          }
          await quiet(frame);
          back = await isBack();
        }
        // Section pliée ou mode : le même bouton défait, plus vite qu'un rechargement.
        const undoable = !back && !info && !row && !left() && before;
        if (undoable && (await name(trigger)) === before) {
          await press(trigger);
          for (let i = 0; i < 3 && !back && !redrawn; i++) {
            await quiet(frame);
            back = await isBack();
            const now = await look();
            redrawn = !back && now?.size === start?.size && now?.text === start?.text;
          }
        }
        clean = back || redrawn;
      }
      // Réglage gardé dans le navigateur (thème, bandeau fermé) : remis avant la page suivante.
      if ((await readStorage(frame)) !== storage) {
        await writeStorage(frame, storage);
        clean = false;
      }
      if (await restoreCookies(page, cookies)) clean = false;
      return { clean: clean && !left(), rows, redrawn };
    } finally {
      armed = false;
      net.stop();
      await release();
    }
  };

  await page.route("**/*", stay);
  page.on("download", noDownload);
  page.on("popup", noWindow);
  try {
    await noOpen();
    let found = await collect(ATTR);
    const refind = (el: Collected) => found.find((other) => nameOf(other) === nameOf(el));
    let queue: Try[] = found
      .filter((el) => isTrigger(el) && input.claim(el))
      .map((trigger) => ({ trigger }));
    say(`states: ${queue.length} buttons to try for pop-ups`);
    while (queue.length) {
      if (Date.now() > deadline || result.popups >= input.max) {
        result.truncated = true;
        say("states: pop-ups, limit reached");
        break;
      }
      const next = queue.shift()!;
      const trigger = refind(next.trigger);
      // Bouton absent après un rechargement.
      if (!trigger) continue;
      const taken = result.popups;
      const { clean, rows, redrawn } = await attempt({ ...next, trigger }).catch(() => ({
        clean: false,
        rows: [] as string[],
        redrawn: false,
      }));
      if (!next.row) queue.unshift(...rows.map((row) => ({ trigger, row })));
      // Ligne qui change la page (filtre, tri) : les autres du même menu passent après les boutons.
      else if (!clean && result.popups === taken) {
        const same = (one: Try) => one.row && nameOf(one.trigger) === nameOf(next.trigger);
        queue = [...queue.filter((one) => !same(one)), ...queue.filter(same)];
      }
      if (clean || !queue.length) {
        if (!clean) await input.reload();
        // Éléments recréés : leurs marques sont perdues.
        else if (redrawn) found = await collect(ATTR);
        continue;
      }
      await input.reload();
      await ctx.scopes.reset();
      await noOpen();
      found = await collect(ATTR);
    }
    return result;
  } finally {
    page.off("download", noDownload);
    page.off("popup", noWindow);
    await page.unroute("**/*", stay).catch(noop);
  }
}
