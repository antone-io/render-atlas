import type { Rect } from "./store.js";

/** Fenêtre : rôle ARIA, ou `<dialog>` ouvert. */
export const DIALOG_SELECTOR = "[role=dialog], [role=alertdialog], [aria-modal=true], dialog[open]";

export type DialogInfo = {
  component: string;
  role: string;
  title: string;
  /** Même fenêtre pour deux boutons (cartes répétées) : même empreinte. */
  signature: string;
  rect: Rect;
  /** Hauteur de contenu cachée par un défilement dans la fenêtre. */
  more: number;
};

export type DialogArgs = {
  /** `mark` : note les fenêtres déjà là. `find` : rend la dernière ouverte depuis. */
  mode: "mark" | "find";
  selector: string;
  /** Marqueurs : fenêtre déjà là, fenêtre trouvée. */
  before: string;
  found: string;
  componentAttribute: string;
};

/** Fenêtres visibles de la page, shadow DOM ouverts compris (dans la page). */
export function scanDialogs({
  mode,
  selector,
  before,
  found,
  componentAttribute,
}: DialogArgs): DialogInfo | null {
  const roots: Array<Document | ShadowRoot> = [document];
  for (let i = 0; i < roots.length; i++)
    for (const el of roots[i]!.querySelectorAll("*")) if (el.shadowRoot) roots.push(el.shadowRoot);
  const all = (query: string) =>
    roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>(query)]);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    return (
      r.width >= 40 &&
      r.height >= 24 &&
      !el.closest("[aria-hidden=true]") &&
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    );
  };
  const opaque = (el: Element) => {
    const color = getComputedStyle(el).backgroundColor;
    if (color === "transparent") return false;
    const alpha = /^rgba\([^)]*,\s*([\d.]+)\)$|\/\s*([\d.]+%?)\s*\)$/.exec(color);
    const value = alpha?.[1] ?? alpha?.[2];
    return value === undefined || parseFloat(value) / (value.endsWith("%") ? 100 : 1) > 0.9;
  };
  /**
   * Panneau dessiné : le rôle est souvent sur une enveloppe sans taille, ou de tout l'écran, avec le
   * voile dedans. Le plus grand bloc qui ne couvre pas l'écran, ou celui qui le couvre et le cache.
   */
  const panelOf = (dialog: HTMLElement): HTMLElement | null => {
    let best: HTMLElement | null = null;
    let area = 0;
    const queue = [dialog];
    while (queue.length) {
      const el = queue.shift()!;
      const r = el.getBoundingClientRect();
      const full = r.width >= vw * 0.98 && r.height >= vh * 0.98;
      if (visible(el) && (!full || opaque(el))) {
        if (r.width * r.height > area) [best, area] = [el, r.width * r.height];
        continue;
      }
      if (el.getAttribute("aria-hidden") !== "true") queue.push(...([...el.children] as never[]));
    }
    return best;
  };
  const open = all(selector).flatMap((dialog) => {
    const panel = panelOf(dialog);
    return panel ? [{ dialog, panel }] : [];
  });
  if (mode === "mark") {
    for (const el of all(`[${before}], [${found}]`)) {
      el.removeAttribute(before);
      el.removeAttribute(found);
    }
    for (const { dialog } of open) dialog.setAttribute(before, "");
    return null;
  }
  // Fenêtre posée par-dessus une autre : la dernière du document.
  const last = open.filter(({ dialog }) => !dialog.closest(`[${before}]`)).at(-1);
  if (!last) return null;
  const { dialog, panel } = last;
  for (const el of all(`[${found}]`)) el.removeAttribute(found);
  dialog.setAttribute(found, "");
  const root = dialog.getRootNode() as Document | ShadowRoot;
  const byId = (ids: string | null) =>
    clean(
      (ids ?? "")
        .split(/\s+/)
        .map((id) => root.getElementById(id)?.innerText)
        .join(" "),
    );
  const heading = dialog.querySelector<HTMLElement>("h1, h2, h3, h4, [role=heading]");
  const title = (
    byId(dialog.getAttribute("aria-labelledby")) ||
    clean(dialog.getAttribute("aria-label")) ||
    clean(heading?.innerText) ||
    clean(panel.innerText.split("\n").find((line) => line.trim()))
  ).slice(0, 80);
  // Le nom d'une carte (« Renommer “Projet A” ») et un nombre ne font pas une autre fenêtre.
  const plain = (text: string) =>
    clean(
      text
        .toLowerCase()
        .replace(/«[^»]*»|“[^”]*”|"[^"]*"/g, "“”")
        .replace(/\d+/g, "#"),
    );
  const named = [dialog, panel, ...dialog.querySelectorAll(`[${componentAttribute}]`)]
    .map((el) => el.getAttribute(componentAttribute) ?? "")
    .find((name) => /^[A-Z][A-Za-z0-9]{2,}$/.test(name));
  const role = dialog.getAttribute("role") || "dialog";
  const actions = [...panel.querySelectorAll<HTMLElement>("button")].slice(-3);
  const scrolls = (el: Element) =>
    el.tagName !== "TEXTAREA" && /auto|scroll/.test(getComputedStyle(el).overflowY);
  const hidden = [dialog, ...dialog.querySelectorAll("*")]
    .filter(scrolls)
    .map((el) => el.scrollHeight - el.clientHeight);
  const r = panel.getBoundingClientRect();
  return {
    component: named ?? "Dialog",
    role,
    title,
    signature: [named ?? "", role, plain(title), ...actions.map((el) => plain(el.innerText))].join(
      "|",
    ),
    rect: { x: r.x, y: r.y, width: r.width, height: r.height },
    more: Math.max(0, ...hidden),
  };
}

/**
 * Bouton qui ferme la fenêtre trouvée, quand Échap ne suffit pas : marqué `mark`. Jamais un bouton
 * qui envoie un formulaire (dans la page).
 */
export function markCloser([found, mark]: readonly [string, string]): boolean {
  const CLOSE = /^(close|fermer|cancel|annuler|dismiss|x|×|✕|✖)$/i;
  for (const old of document.querySelectorAll(`[${mark}]`)) old.removeAttribute(mark);
  const dialog = document.querySelector(`[${found}]`);
  for (const el of dialog?.querySelectorAll<HTMLButtonElement>("button, [role=button]") ?? []) {
    if (el.type === "submit" && el.form) continue;
    const icon = el.querySelector("svg.lucide-x") ? "x" : "";
    const names = [el.getAttribute("aria-label"), el.title, el.innerText, icon];
    if (!names.some((name) => CLOSE.test((name ?? "").trim()))) continue;
    el.setAttribute(mark, "");
    return true;
  }
  return false;
}
