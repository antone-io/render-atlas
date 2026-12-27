/** Élément interactif repéré dans la page : premier exemplaire visible de son type. */
export type Collected = {
  /** Valeur du marqueur posé sur l'élément (`[attr="id"]`). */
  id: string;
  key: string;
  label: string;
  component: string;
  text: string;
  isField: boolean;
  disabled: boolean;
  /** Déclencheur de menu ou de panneau : cliqué pour l'état ouvert. */
  openable: boolean;
  popup: boolean;
  tooltip: boolean;
  occurrences: number;
  /**
   * Caché au repos, montré par une règle CSS `:hover` (`hover`) ou `:focus-within` / `:focus`
   * (`focus`) sur l'élément ou un ancêtre (bouton « ⋯ » d'une ligne, par exemple). Pour le montrer :
   * forcer `hover` et `focus-within` sur l'élément et tous ses ancêtres, ou survoler `revealHost`.
   */
  reveal?: "hover" | "focus";
  /** Sélecteur de l'ancêtre visible le plus proche (marqué `<attr>-host`), à survoler pour `reveal`. */
  revealHost?: string;
  /** Hors de la fenêtre ou coupé par un conteneur qui défile : à faire défiler avant la capture. */
  scroll?: boolean;
  /** Dans un shadow DOM ouvert (les sélecteurs CSS de Playwright le traversent, pas `DOM.querySelector`). */
  shadow?: boolean;
  /** Élément sans rôle, cliquable d'après son curseur (`cursor: pointer`) : div-bouton, épingle. */
  clickable?: boolean;
  /**
   * Vrai clic permis pour chercher un contenu montré en JS (bulle, panneau) : ni champ, ni case,
   * ni onglet, ni lien vers une page, ni submit, ni libellé destructif, ni désactivé.
   */
  probeClick?: boolean;
  /** Un de ses noms (bulle, icône, texte) annonce une suppression, une sortie ou un téléchargement. */
  risky?: boolean;
  /** Dans une fenêtre déjà ouverte. */
  inDialog?: boolean;
  /** Case, radio ou interrupteur actif : un clic le coche (variante `checked`). */
  checkable?: boolean;
  /**
   * Déclencheur d'un type déjà vu, au texte différent : pas d'états forcés, seulement ouvert (clic)
   * pour capturer ce qu'il montre (menu, modale), si ce contenu est nouveau.
   */
  variant?: boolean;
  /**
   * Case, radio ou interrupteur dont le vrai `<input>` est caché (sr-only, opacité 0) : sélecteur
   * du substitut visible (`<label>` ou parent proche), qui donne la zone de capture.
   */
  proxy?: string;
};

export type CollectArgs = {
  attr: string;
  dangerSource: string;
  ignore: string[];
  componentAttribute: string;
  /** Avec `risky` : libellés à ne pas cliquer pour chercher une fenêtre. */
  riskySource?: string;
  /** Textes différents gardés par type (défaut : 5). */
  variants?: number;
  /** Exemplaire pas encore coché préféré : la variante `checked` le montre coché. */
  preferUnchecked?: boolean;
};

/**
 * Repère les éléments interactifs, calcule leur type et pose le marqueur `attr` sur le premier
 * exemplaire de chaque type (visible dans la fenêtre d'abord, puis à faire défiler, puis révélé au
 * survol). Parcourt les shadow DOM ouverts. Tourne dans la page (`page.evaluate`) : aucune
 * dépendance, aucune variable extérieure.
 */
export function collectElements({
  attr,
  dangerSource,
  ignore,
  componentAttribute,
  preferUnchecked,
  riskySource,
  variants = 5,
}: CollectArgs): Collected[] {
  const danger = new RegExp(dangerSource, "i");
  const SELECTOR = [
    "button",
    "a[href]",
    "input:not([type=hidden])",
    "textarea",
    "select",
    "summary",
    "[contenteditable=true]",
    "[contenteditable='']",
    '[tabindex]:not([tabindex^="-"])',
    // Widgets ARIA : div ou span qui jouent un contrôle.
    ...[
      "button",
      "link",
      "menuitem",
      "menuitemradio",
      "menuitemcheckbox",
      "option",
      "tab",
      "switch",
      "checkbox",
    ].map((r) => `[role=${r}]`),
    ...["radio", "combobox", "textbox", "searchbox", "slider", "spinbutton", "treeitem"].map(
      (r) => `[role=${r}]`,
    ),
  ].join(", ");
  const BASE_IGNORE = "[aria-hidden=true], [inert]";
  // Contrôles à état (case, onglet, option) : un clic change la page sans rien ouvrir.
  const NO_CLICK_ROLES = [
    "checkbox",
    "switch",
    "radio",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "tab",
    "slider",
    "spinbutton",
    "combobox",
    "textbox",
    "searchbox",
    "treeitem",
  ];
  const HOST = `${attr}-host`;
  const PROXY = `${attr}-proxy`;
  // Variantes ouvertes par type et par page, au plus (texte différent du premier exemplaire).
  const VARIANTS = variants;
  let skip = [...ignore, BASE_IGNORE].join(", ");
  try {
    document.querySelector(skip);
  } catch {
    // Sélecteur de la config invalide : on garde seulement les exclusions de base.
    skip = BASE_IGNORE;
  }
  // Classes de mise en page (Tailwind) : ne changent pas le rendu de l'élément lui-même.
  const LAYOUT =
    /^(-?m[trblxyse]?-|-?space-|w-|min-w-|max-w-|min-h-|max-h-|flex-1|flex-none|flex-auto|grow|shrink|basis-|self-|order-|col-|row-|top-|left-|right-|bottom-|inset-|z-|truncate|hidden|block|inline|contents|relative|absolute|fixed|sticky|static|translate-|data-\[|group|peer|animate-|transition|duration-|ease-)/;
  // Rendu calculé : sépare deux éléments sans classe mais stylés autrement (CSS par sélecteur).
  const LOOK = [
    "backgroundColor",
    "color",
    "borderTopWidth",
    "borderTopColor",
    "borderRadius",
    "fontSize",
    "fontWeight",
    "paddingTop",
    "paddingLeft",
    "textDecorationLine",
    "boxShadow",
  ] as const;
  const hash = (text: string) => {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
  const labelledBy = (el: HTMLElement) => {
    const root = el.getRootNode() as Document | ShadowRoot;
    return (el.getAttribute("aria-labelledby") ?? "")
      .split(/\s+/)
      .map((id) => (id ? clean(root.getElementById(id)?.textContent) : ""))
      .filter(Boolean)
      .join(" ");
  };
  // Icône seule : nom de l'icône (`data-icon`, classe lucide « lucide-ellipsis » → « ellipsis »).
  const ICON = "[data-icon], [data-lucide], svg[class*='lucide-']";
  const iconOf = (el: HTMLElement) => {
    const icon = el.matches(ICON) ? el : el.querySelector(ICON);
    if (!icon) return "";
    const named = icon.getAttribute("data-icon") || icon.getAttribute("data-lucide");
    if (named) return named;
    const cls = [...icon.classList].find((c) => c.startsWith("lucide-") && !c.endsWith("-icon"));
    return cls ? cls.slice("lucide-".length).replace(/-/g, " ") : "";
  };
  const toggle = (el: HTMLElement) =>
    el.tagName === "INPUT" && ["radio", "checkbox"].includes((el as HTMLInputElement).type);
  const labelOf = (el: HTMLElement) =>
    (
      clean(el.getAttribute("aria-label")) ||
      labelledBy(el) ||
      clean(el.getAttribute("title")) ||
      clean(el.getAttribute("placeholder")) ||
      clean(el.innerText) ||
      clean(el.textContent) ||
      // Valeur d'une case (« on » par défaut) : pas un nom.
      (toggle(el) ? "" : clean((el as HTMLInputElement).value)) ||
      clean([...((el as HTMLInputElement).labels ?? [])].map((l) => l.innerText).join(" ")) ||
      clean(el.querySelector("img[alt]")?.getAttribute("alt")) ||
      // La coche ou le tiret d'une case est son dessin, pas son nom.
      (el.matches("[role=checkbox], [role=radio], [role=switch]") ? "" : iconOf(el)) ||
      // Radio ou case sans nom (cercle seul) : texte de la ligne qui la porte.
      clean(
        (
          el.parentElement?.closest(
            "label, [role=menuitemradio], [role=menuitemcheckbox], [role=option]",
          ) as HTMLElement | null
        )?.innerText,
      )
    ).slice(0, 60);

  // Racines à parcourir : le document et chaque shadow DOM ouvert, même imbriqué.
  const roots: Array<Document | ShadowRoot> = [document];
  for (let i = 0; i < roots.length; i++) {
    for (const el of roots[i]!.querySelectorAll("*")) if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  const all = (selector: string) =>
    roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>(selector)]);
  for (const old of all(`[${attr}]`)) old.removeAttribute(attr);
  for (const old of all(`[${HOST}]`)) old.removeAttribute(HOST);
  for (const old of all(`[${PROXY}]`)) old.removeAttribute(PROXY);

  // Règles CSS qui montrent un élément au survol ou au focus (`.group:hover .x { display: flex }`,
  // `group-hover:opacity-100` de Tailwind, imbriqué ou non) : sélecteur sans la pseudo-classe.
  const reveals: Array<{ selector: string; kind: "hover" | "focus" }> = [];
  const PSEUDO = /:(hover|focus-within|focus-visible|focus)\b/g;
  const showsSomething = (style: CSSStyleDeclaration) =>
    (style.display !== "" && style.display !== "none") ||
    (style.opacity !== "" && Number(style.opacity) > 0) ||
    style.visibility === "visible";
  const record = (full: string, style: CSSStyleDeclaration) => {
    if (!/:(hover|focus-within|focus-visible|focus)\b/.test(full) || !showsSomething(style)) return;
    const kind = /:hover\b/.test(full) ? "hover" : "focus";
    for (const part of full.split(/,(?![^(]*\))/)) {
      if (!/:(hover|focus-within|focus-visible|focus)\b/.test(part)) continue;
      const selector =
        part
          .replace(PSEUDO, "")
          .replace(/\(\s*\)/g, "(*)")
          .trim() || "*";
      try {
        document.createDocumentFragment().querySelector(selector);
        reveals.push({ selector, kind });
      } catch {
        // Sélecteur que le navigateur ne sait pas tester : ignoré.
      }
    }
  };
  const walk = (rules: CSSRuleList, parent: string) => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches) continue;
      if (rule instanceof CSSStyleRule) {
        // Règle imbriquée : `&` vaut le sélecteur parent ; sans `&`, descendante du parent.
        const own = rule.selectorText;
        const full = parent
          ? own.includes("&")
            ? own.replaceAll("&", `:is(${parent})`)
            : `:is(${parent}) ${own}`
          : own;
        record(full, rule.style);
        if (rule.cssRules?.length) walk(rule.cssRules, full);
      } else if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) {
        walk((rule as CSSGroupingRule).cssRules, parent);
      } else if (parent && "style" in rule) {
        // Déclarations dans un @media imbriqué (CSSNestedDeclarations) : sélecteur du parent.
        record(parent, (rule as CSSStyleRule).style);
      }
    }
  };
  const sheets = roots.flatMap((root) => [...root.styleSheets, ...(root.adoptedStyleSheets ?? [])]);
  for (const sheet of sheets) {
    try {
      walk(sheet.cssRules, "");
    } catch {
      // Feuille d'une autre origine : règles illisibles.
    }
  }

  const shown = (el: Element) =>
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // Nœud qui cache lui-même (pas seulement par héritage d'un parent caché).
  const hides = (el: Element) => {
    const s = getComputedStyle(el);
    const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
    return (
      s.display === "none" ||
      Number(s.opacity) < 0.05 ||
      (s.visibility === "hidden" && parent?.visibility !== "hidden")
    );
  };
  const parentOf = (el: Element): Element | null =>
    el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null);
  /** Élément caché que le survol ou le focus d'un ancêtre montre : type de règle et ancêtre visible. */
  const revealOf = (el: HTMLElement) => {
    if (!reveals.length) return null;
    const chain: Element[] = [];
    let host: Element | null = el;
    while (host && !shown(host)) {
      chain.push(host);
      host = parentOf(host);
    }
    if (!host || host === document.body || host === document.documentElement) return null;
    const hr = host.getBoundingClientRect();
    if (hr.width < 2 || hr.height < 2) return null;
    let kind: "hover" | "focus" | null = null;
    for (const node of chain) {
      if (!hides(node)) continue;
      const rule = reveals.find((r) => node.matches(r.selector));
      // Un nœud caché sans règle qui le montre (section repliée) : pas révélable au survol.
      if (!rule) return null;
      kind = kind === "hover" ? "hover" : rule.kind;
    }
    return kind ? { kind, host } : null;
  };
  /** Coupé par un conteneur qui défile (ou masque) ou hors de la fenêtre. */
  const needsScroll = (el: Element, rect: DOMRect) => {
    if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= vh || rect.left >= vw) return true;
    for (let p = parentOf(el); p && p !== document.body; p = parentOf(p)) {
      const s = getComputedStyle(p);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const r = p.getBoundingClientRect();
      if (
        rect.bottom <= r.top ||
        rect.top >= r.bottom ||
        rect.right <= r.left ||
        rect.left >= r.right
      )
        return true;
    }
    return false;
  };
  // Zone cliquable sans rôle (curseur main) : son plus haut nœud au curseur pointer.
  const clickables = all("body *").filter((el) => {
    if (el.matches(SELECTOR) || el.closest(SELECTOR) || el.querySelector(SELECTOR)) return false;
    if (["svg", "path", "img", "label", "option"].includes(el.tagName.toLowerCase())) return false;
    if (getComputedStyle(el).cursor !== "pointer") return false;
    const parent = parentOf(el);
    return !parent || getComputedStyle(parent).cursor !== "pointer";
  });

  /** Case ou radio cachée à l'œil (sr-only, opacité 0, découpée, 1 px), restée dans le flux. */
  const visuallyHidden = (el: HTMLElement) => {
    if (!toggle(el) || el.closest("[hidden]") || getComputedStyle(el).display === "none")
      return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return (
      r.width < 4 ||
      r.height < 4 ||
      Number(s.opacity) < 0.05 ||
      (s.position === "absolute" && s.clip !== "auto" && s.clip !== "") ||
      s.clipPath !== "none"
    );
  };
  // Substitut visible : son `<label>` (for= ou englobant), sinon le parent visible le plus proche.
  const proxyOf = (el: HTMLElement): HTMLElement | null => {
    const sized = (p: Element) => {
      const r = p.getBoundingClientRect();
      return r.width >= 8 && r.height >= 8 && r.width <= 600 && r.height <= 200 && shown(p);
    };
    const label = (el as HTMLInputElement).labels?.[0];
    if (label && sized(label)) return label;
    let p = parentOf(el);
    for (let i = 0; p && p !== document.body && i < 4; p = parentOf(p), i++)
      if (sized(p)) return p as HTMLElement;
    return null;
  };

  type Candidate = {
    el: HTMLElement;
    rank: number;
    scroll: boolean;
    reveal: ReturnType<typeof revealOf>;
    proxy: HTMLElement | null;
  };
  const candidates: Candidate[] = [];
  for (const el of [...all(SELECTOR), ...clickables]) {
    if (el.closest(skip)) continue;
    const proxy = visuallyHidden(el) ? proxyOf(el) : null;
    if (proxy) {
      candidates.push({
        el,
        rank: 0,
        scroll: needsScroll(proxy, proxy.getBoundingClientRect()),
        reveal: null,
        proxy,
      });
      continue;
    }
    const rect = el.getBoundingClientRect();
    let reveal: ReturnType<typeof revealOf> = null;
    if (!shown(el) || rect.width < 2 || rect.height < 2) {
      reveal = revealOf(el);
      if (!reveal) continue;
    }
    // Conteneur focusable géant (zone de défilement, carte pleine page) : pas un contrôle.
    if (rect.width > vw * 0.9 && rect.height > vh * 0.5) continue;
    const scroll = !reveal && needsScroll(el, rect);
    candidates.push({ el, rank: reveal ? 2 : scroll ? 1 : 0, scroll, reveal, proxy: null });
  }
  // Exemplaire capturé : visible d'abord, puis à faire défiler, puis révélé au survol.
  const ticked = ({ el }: Candidate) => Number(toggle(el) && (el as HTMLInputElement).checked);
  candidates.sort((a, b) => a.rank - b.rank || (preferUnchecked ? ticked(a) - ticked(b) : 0));

  const seen = new Map<string, number>();
  // Textes déjà retenus par type (premier exemplaire et variantes), en minuscules.
  const texts = new Map<string, Set<string>>();
  const out: Collected[] = [];
  for (const { el, scroll, reveal, proxy } of candidates) {
    const role = el.getAttribute("role") || "";
    const tag = el.tagName.toLowerCase();
    const type = tag === "input" ? (el as HTMLInputElement).type : "";
    const isField = ["input", "textarea", "select"].includes(tag) || el.isContentEditable;
    const clickable = clickables.includes(el);
    // Nom minifié (composant de bibliothèque : « ot », « Ae ») : balise à la place.
    const named = el.getAttribute(componentAttribute) ?? "";
    const component = /^[A-Z][A-Za-z0-9]{2,}$/.test(named) ? named : tag;
    const style = [...el.classList]
      .map((c) => c.replace(/^(sm|md|lg|xl|2xl|max-\w+):/, ""))
      .filter((c) => !LAYOUT.test(c))
      .sort()
      .join(" ");
    // Input caché : le rendu est celui de son substitut.
    const computed = getComputedStyle(proxy ?? el);
    const look = hash(LOOK.map((p) => computed[p]).join("|"));
    const disabled =
      (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true";
    const flags = [
      disabled ? "disabled" : "",
      el.getAttribute("aria-pressed") === "true" ||
      el.getAttribute("aria-selected") === "true" ||
      el.getAttribute("aria-checked") === "true"
        ? "selected"
        : "",
      clickable ? "clickable" : "",
      reveal ? `on ${reveal.kind}` : "",
    ].filter(Boolean);
    const key = [component, style, role, type, flags.join(","), look].join("|");
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);

    const text = labelOf(el);
    const popup = el.getAttribute("aria-haspopup");
    const hasPopup = Boolean(popup && popup !== "false");
    const href = el.getAttribute("href");
    const openable =
      (hasPopup || el.getAttribute("aria-expanded") === "false") &&
      // Bouton submit hors formulaire (type par défaut d'un <button>) : n'envoie rien.
      !((el as HTMLButtonElement).type === "submit" && (el as HTMLButtonElement).form) &&
      !(tag === "a" && href && !href.startsWith("#")) &&
      !disabled &&
      !danger.test(`${text} ${el.getAttribute("aria-label") ?? ""}`);
    const probeClick =
      !isField &&
      !disabled &&
      !openable &&
      !NO_CLICK_ROLES.includes(role) &&
      // Bascule (aria-pressed, aria-selected, aria-checked) : un clic change un réglage de la page.
      !["aria-pressed", "aria-selected", "aria-checked"].some((a) => el.hasAttribute(a)) &&
      tag !== "label" &&
      !(tag === "a" && href && !href.startsWith("#")) &&
      !((el as HTMLButtonElement).type === "submit" && (el as HTMLButtonElement).form) &&
      !danger.test(`${text} ${el.getAttribute("aria-label") ?? ""}`);
    const checkable =
      (toggle(el) || ["checkbox", "switch", "radio"].includes(role)) &&
      !disabled &&
      !danger.test(`${text} ${el.getAttribute("aria-label") ?? ""}`);
    // Type déjà vu : gardé seulement comme déclencheur au texte nouveau (« Nouveau lien » après
    // « Ajouter un breakpoint »), pour ouvrir ce qu'il montre.
    const said = texts.get(key) ?? new Set<string>();
    texts.set(key, said);
    const lower = text.toLowerCase();
    if (
      count > 1 &&
      (!(openable || probeClick) || !lower || said.has(lower) || said.size > VARIANTS)
    )
      continue;
    said.add(lower);
    const id = String(out.length);
    el.setAttribute(attr, id);
    const item: Collected = {
      id,
      key,
      label: [component, role && `[${role}]`, type && `(${type})`, ...flags]
        .filter(Boolean)
        .join(" "),
      component,
      text,
      isField,
      disabled,
      openable,
      popup: hasPopup,
      tooltip: el.hasAttribute("aria-describedby") && !disabled,
      occurrences: 0,
    };
    if (reveal) {
      reveal.host.setAttribute(HOST, id);
      item.reveal = reveal.kind;
      item.revealHost = `[${HOST}="${id}"]`;
    }
    if (scroll) item.scroll = true;
    if (el.getRootNode() !== document) item.shadow = true;
    if (clickable) item.clickable = true;
    if (probeClick) item.probeClick = true;
    if (checkable) item.checkable = true;
    if (count > 1) item.variant = true;
    if (riskySource) {
      const names = [text, el.getAttribute("aria-label"), el.title, el.innerText, iconOf(el)];
      if (new RegExp(riskySource, "i").test(names.join(" ").slice(0, 400))) item.risky = true;
      if (el.closest("[role=dialog], [role=alertdialog], [aria-modal=true], dialog[open]"))
        item.inDialog = true;
    }
    if (proxy) {
      proxy.setAttribute(PROXY, id);
      item.proxy = `[${PROXY}="${id}"]`;
    }
    out.push(item);
  }
  for (const item of out) item.occurrences = seen.get(item.key) ?? 1;
  return out;
}
