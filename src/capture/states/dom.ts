import type { BrowserContext, CDPSession, Frame, Page } from "playwright";

import type { Rect, Viewport } from "./store.js";

/** Marqueur posé sur les éléments à capturer (`collectElements`). */
export const ATTR = "data-atlas-state";
/** Marqueur des panneaux déjà visibles avant un clic ou un survol. */
const PRE = "data-atlas-pre";
/** Marqueur posé sur la racine d'un frame pour retrouver son id CDP. */
const FRAME_ATTR = "data-atlas-frame";

export const PANEL_SELECTOR =
  "[role=menu], [role=listbox], [role=dialog], [role=tooltip], [role=tree], [aria-modal=true], dialog[open], [popover]";
export const ITEM_SELECTOR =
  "[role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], button, a[href]";

export const selectorOf = (id: string) => `[${ATTR}="${id}"]`;

/** Page ou frame : les deux exécutent du code dans leur document. */
type Doc = Page | Frame;

export type MarkedRect = Rect & { covered: boolean; hidden: boolean };

/**
 * Cherche un sélecteur dans le document et dans les shadow roots ouverts. Source évaluée par CDP
 * (`Runtime.evaluate`) dans le monde isolé du frame.
 */
const DEEP_FIND = `(selector) => {
  const find = (root) => {
    const hit = root.querySelector(selector);
    if (hit) return hit;
    for (const el of root.querySelectorAll("*")) {
      if (!el.shadowRoot) continue;
      const deep = find(el.shadowRoot);
      if (deep) return deep;
    }
    return null;
  };
  return find(document);
}`;

/** Rectangle (coordonnées du frame) d'un élément marqué, ou null. `hidden` : masqué, de taille nulle ou transparent. */
export function rectOf(
  doc: Doc,
  id: string,
  selector = selectorOf(id),
): Promise<MarkedRect | null> {
  return doc
    .evaluate((selector) => {
      // Même recherche que DEEP_FIND (pas de new Function : refusé par une CSP stricte).
      const find = (root: Document | ShadowRoot): Element | null => {
        const hit = root.querySelector(selector);
        if (hit) return hit;
        for (const el of root.querySelectorAll("*")) {
          const deep = el.shadowRoot && find(el.shadowRoot);
          if (deep) return deep;
        }
        return null;
      };
      const el = find(document);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const hidden =
        r.width < 2 ||
        r.height < 2 ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
        Number(getComputedStyle(el).opacity) < 0.1;
      // Centre couvert par un autre élément (tiroir, voile) : la capture montrerait l'intrus.
      const root = el.getRootNode() as Document | ShadowRoot;
      const hit = root.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      // Élément sans pointeur (épingle décorative sur une iframe) : le point tombe dessous, pas un voile.
      const through = getComputedStyle(el).pointerEvents === "none";
      const covered = Boolean(hit && !through && !el.contains(hit) && !hit.contains(el));
      return { x: r.x, y: r.y, width: r.width, height: r.height, covered, hidden };
    }, selector)
    .catch(() => null);
}

/** Nombre de pixels différents entre deux PNG de même taille (décodés dans la page). */
export async function diffPixels(page: Page, a: Buffer, b: Buffer): Promise<number> {
  if (a.equals(b)) return 0;
  return page
    .evaluate(
      async ([a64, b64]) => {
        const decode = async (s: string) => {
          const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(bitmap, 0, 0);
          return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        };
        const [x, y] = await Promise.all([decode(a64), decode(b64)]);
        if (x.width !== y.width || x.height !== y.height) return Number.MAX_SAFE_INTEGER;
        let diff = 0;
        for (let i = 0; i < x.data.length; i += 4) {
          // Écart de 1 sur un canal : bruit d'encodage, pas un changement.
          if (
            Math.abs(x.data[i]! - y.data[i]!) > 1 ||
            Math.abs(x.data[i + 1]! - y.data[i + 1]!) > 1 ||
            Math.abs(x.data[i + 2]! - y.data[i + 2]!) > 1
          )
            diff++;
        }
        return diff;
      },
      [a.toString("base64"), b.toString("base64")] as const,
    )
    .catch(() => Number.MAX_SAFE_INTEGER);
}

// ---------------------------------------------------------------------------------------------
// Frames : session CDP, id CDP, position dans la page.

/**
 * Un frame vu par le protocole Chrome. `cdp` : session de la page, ou du frame lui-même quand il
 * tourne dans un autre processus (iframe d'une autre origine). `frameId` : id CDP du frame.
 */
export type FrameScope = { frame: Frame; cdp: CDPSession; frameId: string; world?: number };

type FrameTree = { frame: { id: string }; childFrames?: FrameTree[] };
const flatten = (tree: FrameTree): string[] => [
  tree.frame.id,
  ...(tree.childFrames ?? []).flatMap(flatten),
];

/**
 * Fabrique des portées CDP, une par frame (en cache). Un frame d'un autre processus a sa propre
 * session (`newCDPSession(frame)` réussit) ; un frame du même processus passe par la session de
 * son parent, son id CDP retrouvé par un marqueur posé sur sa racine.
 */
export function frameScopes(page: Page, context: BrowserContext, main: CDPSession) {
  const scopes = new Map<Frame, Promise<FrameScope>>();
  const own: CDPSession[] = [];
  const enable = async (cdp: CDPSession) => {
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    await cdp.send("DOM.getDocument", { depth: 0 });
  };
  const rootId = async (cdp: CDPSession) =>
    ((await cdp.send("Page.getFrameTree")) as { frameTree: FrameTree }).frameTree.frame.id;
  const make = async (frame: Frame): Promise<FrameScope> => {
    const parent = frame.parentFrame();
    if (!parent) return { frame, cdp: main, frameId: await rootId(main) };
    const session = await context.newCDPSession(frame).catch(() => null);
    if (session) {
      own.push(session);
      await enable(session);
      return { frame, cdp: session, frameId: await rootId(session) };
    }
    const up = await scopeOf(parent);
    const token = Math.random().toString(36).slice(2);
    await frame.evaluate(([attr, token]) => document.documentElement.setAttribute(attr, token), [
      FRAME_ATTR,
      token,
    ] as const);
    const { frameTree } = (await up.cdp.send("Page.getFrameTree")) as { frameTree: FrameTree };
    for (const frameId of flatten(frameTree)) {
      const world = await isolatedWorld(up.cdp, frameId).catch(() => null);
      if (!world) continue;
      const { result } = await up.cdp.send("Runtime.evaluate", {
        expression: `document.documentElement?.getAttribute(${JSON.stringify(FRAME_ATTR)})`,
        contextId: world,
        returnByValue: true,
      });
      if (result.value === token) return { frame, cdp: up.cdp, frameId, world };
    }
    throw new Error(`frame not found in CDP: ${frame.url()}`);
  };
  const scopeOf = (frame: Frame): Promise<FrameScope> => {
    let scope = scopes.get(frame);
    if (!scope) {
      scope = make(frame);
      scopes.set(frame, scope);
      // Échec gardé une seule fois : un nouvel essai après un rechargement.
      scope.catch(() => scopes.delete(frame));
    }
    return scope;
  };
  return {
    scopeOf,
    /** Oublie les portées (page rechargée : nouveaux frames). */
    async reset() {
      scopes.clear();
      await Promise.all(own.splice(0).map((s) => s.detach().catch(() => undefined)));
      await main.send("DOM.getDocument", { depth: 0 }).catch(() => undefined);
    },
    enableMain: () => enable(main),
    detach: () => Promise.all(own.splice(0).map((s) => s.detach().catch(() => undefined))),
  };
}

export type FrameScopes = ReturnType<typeof frameScopes>;

async function isolatedWorld(cdp: CDPSession, frameId: string): Promise<number> {
  const { executionContextId } = await cdp.send("Page.createIsolatedWorld", {
    frameId,
    worldName: "render-atlas",
  });
  return executionContextId;
}

/** Objet JS (monde isolé du frame) de l'élément marqué `id`, shadow DOM compris. */
async function objectOf(scope: FrameScope, id: string): Promise<string | null> {
  const run = async () => {
    scope.world ??= await isolatedWorld(scope.cdp, scope.frameId);
    const { result } = await scope.cdp.send("Runtime.evaluate", {
      expression: `(${DEEP_FIND})(${JSON.stringify(selectorOf(id))})`,
      contextId: scope.world,
    });
    return result.objectId ?? null;
  };
  // Monde détruit (navigation dans le frame) : un nouveau, une fois.
  return run().catch(() => {
    scope.world = undefined;
    return run();
  });
}

async function nodeOfObject(cdp: CDPSession, objectId: string): Promise<number | null> {
  const request = () => cdp.send("DOM.requestNode", { objectId }).then((r) => r.nodeId || null);
  // Document jamais demandé à cette session : DOM.requestNode le demande d'abord.
  return request().catch(async () => {
    await cdp.send("DOM.getDocument", { depth: 0 });
    return request();
  });
}

/** Id de nœud CDP de l'élément marqué `id` dans le frame, ou null. */
export async function nodeIdOf(scope: FrameScope, id: string): Promise<number | null> {
  const objectId = await objectOf(scope, id);
  return objectId ? nodeOfObject(scope.cdp, objectId) : null;
}

/**
 * Ancêtres de l'élément marqué (parent d'abord, hôte d'un shadow root compris), jusqu'à
 * `depth` niveaux, `body` exclu. Ids de nœuds CDP.
 */
export async function ancestorIdsOf(
  scope: FrameScope,
  id: string,
  depth: number,
): Promise<number[]> {
  let objectId = await objectOf(scope, id);
  const out: number[] = [];
  while (objectId && out.length < depth) {
    const { result } = await scope.cdp.send("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration:
        "function () { const p = this.parentElement || this.getRootNode().host || null; return p && p !== document.body && p !== document.documentElement ? p : null; }",
    });
    objectId = result.objectId ?? null;
    if (!objectId) break;
    const nodeId = await nodeOfObject(scope.cdp, objectId);
    if (nodeId) out.push(nodeId);
  }
  return out;
}

/** Position d'un frame dans la page : origine, échelle (iframe réduite par CSS), zone visible. */
export type FrameBox = { x: number; y: number; scale: number; visible: Rect };

/** Intersection de deux rectangles, ou null si elle est vide. */
export function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width >= 1 && height >= 1 ? { x, y, width, height } : null;
}

/** Rectangle du frame ramené dans la page. */
export const toPage = <T extends Rect>(rect: T, box: FrameBox): T => ({
  ...rect,
  x: box.x + rect.x * box.scale,
  y: box.y + rect.y * box.scale,
  width: rect.width * box.scale,
  height: rect.height * box.scale,
});

/** Rectangle entier (pixels pleins) qui couvre `rect`. */
export const wholePixels = (rect: Rect): Rect => {
  const x = Math.floor(rect.x);
  const y = Math.floor(rect.y);
  return {
    x,
    y,
    width: Math.ceil(rect.x + rect.width) - x,
    height: Math.ceil(rect.y + rect.height) - y,
  };
};

/** Position du frame dans la fenêtre de la page (frames imbriqués compris), ou null s'il est caché. */
export async function frameBox(frame: Frame, viewport: Viewport): Promise<FrameBox | null> {
  const parent = frame.parentFrame();
  if (!parent) return { x: 0, y: 0, scale: 1, visible: { x: 0, y: 0, ...viewport } };
  const up = await frameBox(parent, viewport);
  const owner = up && (await frame.frameElement().catch(() => null));
  if (!up || !owner) return null;
  const local = await owner
    .evaluate((node) => {
      const el = node as HTMLElement;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const html = el as HTMLElement;
      // Iframe réduite par transform : rapport entre taille affichée et taille de mise en page.
      const scale = html.offsetWidth ? r.width / html.offsetWidth : 1;
      const left = (html.clientLeft + parseFloat(s.paddingLeft)) * scale;
      const top = (html.clientTop + parseFloat(s.paddingTop)) * scale;
      const width =
        (html.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) * scale;
      const height =
        (html.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)) * scale;
      return { x: r.x + left, y: r.y + top, width, height, scale };
    })
    .catch(() => null)
    .finally(() => owner.dispose().catch(() => undefined));
  if (!local) return null;
  const content = toPage({ x: local.x, y: local.y, width: local.width, height: local.height }, up);
  const visible = intersect(content, up.visible);
  return visible ? { x: content.x, y: content.y, scale: up.scale * local.scale, visible } : null;
}

/** Deux images du document : le rendu suit les états forcés. */
export const settle = (doc: Doc) =>
  doc
    .evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    .catch(() => undefined);

/**
 * Panneaux (menu, liste, boîte de dialogue, bulle) visibles. `mark` : marque ceux déjà là ;
 * sinon rend les rectangles (coordonnées du frame) des panneaux apparus depuis le marquage.
 */
function scanPanels(doc: Doc, mark: boolean): Promise<Rect[]> {
  return doc.evaluate(
    ([selector, pre, mark]) => {
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        return Number(getComputedStyle(el).opacity) > 0.5;
      };
      const found: Array<{ x: number; y: number; width: number; height: number }> = [];
      for (const el of document.querySelectorAll(selector)) {
        if (!visible(el)) continue;
        if (mark) el.setAttribute(pre, "");
        else if (!el.hasAttribute(pre)) {
          const r = el.getBoundingClientRect();
          found.push({ x: r.x, y: r.y, width: r.width, height: r.height });
        }
      }
      return found;
    },
    [PANEL_SELECTOR, PRE, mark] as const,
  );
}

export const markPanels = (doc: Doc) => scanPanels(doc, true);
export const newPanels = (doc: Doc) => scanPanels(doc, false);
export const clearPanelMarks = (doc: Doc) =>
  doc
    .evaluate((pre) => {
      for (const el of document.querySelectorAll(`[${pre}]`)) el.removeAttribute(pre);
    }, PRE)
    .catch(() => undefined);

/**
 * Premier item du panneau ouvert (non désactivé), marqué `id`. Rend son centre (coordonnées du
 * frame), ou null. Jamais cliqué : survol réel, focus par `focus()`, appui forcé.
 */
export function markFirstItem(doc: Doc, id: string): Promise<{ x: number; y: number } | null> {
  return doc.evaluate(
    ([attr, pre, id, selector]) => {
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        if (
          el.closest(`[${pre}]`) ||
          (el as HTMLButtonElement).disabled ||
          el.getAttribute("aria-disabled") === "true"
        )
          continue;
        const panel = el.closest(
          "[role=menu], [role=listbox], [role=dialog], [aria-modal=true], dialog[open], [popover]",
        );
        const r = el.getBoundingClientRect();
        if (!panel || r.width < 2 || r.height < 2) continue;
        el.setAttribute(attr, id);
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }
      return null;
    },
    [ATTR, PRE, id, ITEM_SELECTOR] as const,
  );
}

/**
 * Items d'un panneau apparu (non marqué `PRE`) parmi les éléments marqués `from` (collecte dédiée) :
 * reçoivent le marqueur `ATTR` = `prefix` + leur id. Rend les ids d'origine retenus.
 */
export function adoptPanelItems(
  doc: Doc,
  from: string,
  prefix: string,
  exclude: string,
): Promise<string[]> {
  return doc.evaluate(
    ([from, attr, pre, panelSelector, prefix, exclude]) => {
      const kept: string[] = [];
      for (const el of document.querySelectorAll(`[${from}]`)) {
        const panel = el.closest(panelSelector);
        const id = el.getAttribute(from)!;
        el.removeAttribute(from);
        // Le panneau lui-même (menu focusable) n'est pas un item.
        if (!panel || panel === el || panel.hasAttribute(pre) || el.matches(exclude)) continue;
        el.setAttribute(attr, prefix + id);
        kept.push(id);
      }
      return kept;
    },
    [from, ATTR, PRE, PANEL_SELECTOR, prefix, exclude] as const,
  );
}
