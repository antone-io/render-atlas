import type { Rect } from "./store.js";

/**
 * Contenu montré en JS après un survol ou un clic (bulle, popover, menu, panneau) : repéré par
 * différence entre les éléments visibles avant et après l'action, sans rôle ARIA requis. Les
 * fonctions marquées « dans la page » tournent par `evaluate` : aucune variable extérieure.
 */

/** Racine d'un contenu apparu, marquée `attr="id"`. `rect` couvre la racine et ses descendants apparus. */
export type Appeared = {
  id: string;
  key: string;
  label: string;
  component: string;
  text: string;
  rect: Rect;
};

/**
 * `roots` : contenus apparus (hors du déclencheur). `changed` : un élément est apparu ou a
 * disparu (déclencheur exclu). `removed` : éléments visibles au relevé, disparus depuis.
 */
export type AppearScan = { roots: Appeared[]; changed: boolean; removed: number };

export type AppearArgs = {
  /** `snapshot` : relève les éléments visibles ; `scan` : compare au relevé. */
  mode: "snapshot" | "scan";
  attr: string;
  /** Préfixe des marqueurs posés sur les racines apparues. */
  prefix: string;
  /** Sélecteur du déclencheur : ce qui apparaît dedans (bouton « ⋯ » d'une ligne) n'est pas une bulle. */
  trigger: string;
  ignore: string[];
  componentAttribute: string;
};

/** Relevé des éléments visibles, puis comparaison (dans la page). */
export function scanAppeared({
  mode,
  attr,
  prefix,
  trigger,
  ignore,
  componentAttribute,
}: AppearArgs): AppearScan {
  const KEY = "__renderAtlasSeen";
  const store = window as unknown as Record<string, Set<Element> | undefined>;
  const none: AppearScan = { roots: [], changed: false, removed: 0 };
  const roots: Array<Document | ShadowRoot> = [document];
  for (let i = 0; i < roots.length; i++) {
    for (const el of roots[i]!.querySelectorAll("*")) if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  const elements = roots.flatMap((root) => [...root.querySelectorAll("body *")]);
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    return (
      r.width >= 1 &&
      r.height >= 1 &&
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    );
  };
  if (mode === "snapshot") {
    store[KEY] = new Set(elements.filter(visible));
    return none;
  }
  const seen = store[KEY];
  if (!seen) return none;
  let trig: Element | null = null;
  for (const root of roots) trig ??= root.querySelector(trigger);
  const inTrigger = (el: Element) => Boolean(trig && trig.contains(el));
  const fresh = elements.filter((el) => !seen.has(el) && !inTrigger(el) && visible(el));
  let removed = 0;
  for (const el of seen) if (!inTrigger(el) && (!el.isConnected || !visible(el))) removed++;
  const changed = fresh.length > 0 || removed > 0;
  const freshSet = new Set(fresh);
  const parentOf = (el: Element): Element | null =>
    el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null);
  let skip = [
    ...ignore,
    "[role=status]",
    "[role=alert]",
    "[aria-live=polite]",
    "[aria-live=assertive]",
  ].join(", ");
  try {
    document.querySelector(skip);
  } catch {
    // Sélecteur de la config invalide : exclusions de base seulement.
    skip = "[role=status], [role=alert], [aria-live=polite], [aria-live=assertive]";
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Racine : élément apparu dont aucun ancêtre n'est apparu (toast et zones annoncées exclus).
  let tops = fresh.filter((el) => {
    for (let p = parentOf(el); p; p = parentOf(p)) if (freshSet.has(p)) return false;
    // Iframe apparue : un document chargé, pas une bulle.
    return el.tagName !== "IFRAME" && !el.closest(skip) && !(trig && el.contains(trig));
  });
  const union = (els: Element[]) => {
    const rects = els
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width >= 1 && r.height >= 1);
    const x = Math.max(0, Math.min(...rects.map((r) => r.left)));
    const y = Math.max(0, Math.min(...rects.map((r) => r.top)));
    const right = Math.min(vw, Math.max(...rects.map((r) => r.right)));
    const bottom = Math.min(vh, Math.max(...rects.map((r) => r.bottom)));
    return { x, y, width: right - x, height: bottom - y };
  };
  // Rectangle de la racine et de ses descendants apparus (enfant décalé par transform compris).
  const extent = (root: Element) => union(fresh.filter((el) => root.contains(el)));
  tops = tops.filter((el) => {
    const r = extent(el);
    return r.width >= 8 && r.height >= 8;
  });
  // Plus de 4 racines, ou du contenu disparu : la page a changé de vue (onglet, liste rechargée),
  // pas une bulle posée par-dessus.
  if (!tops.length || tops.length > 4 || removed > 3) return { roots: [], changed, removed };
  // Enveloppe transparente (positionnement seul) : le type est celui de son unique enfant.
  const plain = (el: Element) => {
    const s = getComputedStyle(el);
    return (
      (s.backgroundColor === "transparent" || s.backgroundColor === "rgba(0, 0, 0, 0)") &&
      s.backgroundImage === "none" &&
      s.boxShadow === "none" &&
      parseFloat(s.borderTopWidth) === 0
    );
  };
  const LAYOUT =
    /^(-?m[trblxyse]?-|-?space-|w-|min-w-|max-w-|min-h-|max-h-|flex-1|flex-none|flex-auto|grow|shrink|basis-|self-|order-|col-|row-|top-|left-|right-|bottom-|inset-|z-|truncate|hidden|block|inline|contents|relative|absolute|fixed|sticky|static|translate-|-translate-|data-\[|group|peer|animate-|transition|duration-|ease-|opacity-|pointer-events-)/;
  return {
    changed,
    removed,
    roots: tops.map((top, i) => {
      let el = top;
      while (el.children.length === 1 && plain(el) && freshSet.has(el.children[0]!))
        el = el.children[0]!;
      const id = prefix + i;
      el.setAttribute(attr, id);
      const named = el.getAttribute(componentAttribute) ?? "";
      const component = /^[A-Z][A-Za-z0-9]{2,}$/.test(named) ? named : el.tagName.toLowerCase();
      const role = el.getAttribute("role") || "";
      const style = [...el.classList]
        .map((c) => c.replace(/^(sm|md|lg|xl|2xl|max-\w+):/, ""))
        .filter((c) => !LAYOUT.test(c))
        .sort()
        .join(" ");
      const text = ((el as HTMLElement).innerText || el.textContent || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 60);
      return {
        id,
        key: ["appeared", component, style, role].join("|"),
        label: [component, role && `[${role}]`, "appeared"].filter(Boolean).join(" "),
        component,
        text,
        rect: extent(el),
      };
    }),
  };
}

/**
 * Point (relatif à l'élément) où survoler `selector` sans toucher un contrôle imbriqué (icône
 * « Voir la capture » au centre d'une carte) : grille de points, centre par défaut (dans la page).
 */
export function hoverPoint(selector: string): { x: number; y: number } | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const nested = "button, a[href], input, select, textarea, [role=button], [role=link], [tabindex]";
  for (const fy of [0.5, 0.2, 0.8]) {
    for (const fx of [0.5, 0.1, 0.9, 0.3, 0.7]) {
      const x = r.width * fx;
      const y = r.height * fy;
      const hit = document.elementFromPoint(r.left + x, r.top + y);
      if (!hit || !el.contains(hit)) continue;
      const inner = hit.closest(nested);
      if (!inner || inner === el || !el.contains(inner)) return { x, y };
    }
  }
  return null;
}

/** Attend que le DOM ne bouge plus pendant `quiet` ms, `max` ms au plus (dans la page). */
export function waitQuiet([quiet, max]: readonly [number, number]): Promise<void> {
  return new Promise((resolve) => {
    let timer = 0;
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(done, quiet);
    });
    const cap = window.setTimeout(done, max);
    function done() {
      observer.disconnect();
      clearTimeout(timer);
      clearTimeout(cap);
      resolve();
    }
    timer = window.setTimeout(done, quiet);
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
}

/**
 * Éléments marqués `from` (collecte dédiée) qui sont dans une des racines `inside` : reçoivent
 * le marqueur `attr` = `prefix` + leur id. Rend les ids d'origine retenus (dans la page).
 */
export function adoptInside([from, attr, inside, prefix]: readonly [
  string,
  string,
  string,
  string,
]): string[] {
  const kept: string[] = [];
  for (const el of document.querySelectorAll(`[${from}]`)) {
    const id = el.getAttribute(from)!;
    el.removeAttribute(from);
    if (!el.parentElement?.closest(inside)) continue;
    el.setAttribute(attr, prefix + id);
    kept.push(id);
  }
  return kept;
}
