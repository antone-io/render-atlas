/**
 * Disposition du canevas : un monde infini façon Figma, une section par route
 * (capture pleine page, scénarios, états), une disposition par langue et par écran.
 * Fonctions pures, imports relatifs seulement : testées par Vitest depuis la racine du dépôt.
 * Porté de RenderFlow (scripts/screenshot-canvas.mjs). Différence : la taille des PNG
 * n'est pas lue au build, elle vient des JSON ou de l'image chargée dans le navigateur.
 */

import {
  pageContext,
  scenarioContext,
  stateContext,
  type CaptureContext,
} from "../../../libs/capture-context.ts";

export type Size = { width: number; height: number };
/** Taille CSS d'un fichier du rapport, connue ou mesurée ; null si inconnue. */
export type SizeOf = (file: string) => Size | null;

/** Entrée de `summary.json` (forme minimale : `PageResult` y est assignable). */
export type PageSource = {
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url: string;
  file: string | null;
  width?: number | null;
  height?: number | null;
  warnings?: string[];
  error?: string;
  ok?: boolean;
  status?: number;
  loading?: boolean;
};

/** Capture d'une étape de scénario (`scenarios.json`). La taille est optionnelle. */
export type ScenarioStepSource = {
  action?: string;
  label?: string;
  name?: string;
  status?: string;
  file?: string | null;
  width?: number | null;
  height?: number | null;
};

export type ScenarioSource = {
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url?: string;
  name: string;
  title: string;
  status: string;
  error?: string;
  steps: ScenarioStepSource[];
};

export type StateShot = {
  file?: string | null;
  same?: boolean;
  note?: string;
  width?: number | null;
  height?: number | null;
};

/** Élément de `states.json` : un composant, ses états capturés. */
export type StateSource = {
  label: string;
  component: string;
  text?: string;
  locale: string;
  viewport: string;
  page?: { route: string; routeKey: string; url?: string } | null;
  alsoOn?: string[];
  /** Iframe de l'élément (URL ou nom). */
  frame?: string;
  states: Record<string, StateShot | undefined>;
};

export type CanvasSources = {
  results?: PageSource[];
  scenarios?: ScenarioSource[];
  states?: StateSource[];
  locales?: string[];
  /** Routes dans l'ordre de capture (`summary.order`). Absent : ordre alphabétique. */
  order?: string[];
};

export type ItemKind = "page" | "scenario" | "state";

export type CanvasItem = {
  kind: ItemKind;
  file: string | null;
  placeholder?: string;
  url: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Agrandissement posé dans le monde (2 pour les états). */
  scale: number;
  /** Taille connue (JSON ou image mesurée) ; false : taille de repli en attendant l'image. */
  sized: boolean;
  /** Échec du scénario (badge du panneau). */
  failed: boolean;
  info: [string, string][];
  search: string;
  /** Ce que le rapport sait de la capture (menu « Copy context »). */
  context: CaptureContext;
  /** Bloc « Also here » : index de la capture d'origine (repos de l'élément) dans la disposition. */
  origin?: number;
};

/** Libellés : t = titre de section, h = bloc, r = rangée, s = nom d'une capture. */
export type CanvasLabel = {
  kind: "t" | "h" | "r" | "s";
  x: number;
  y: number;
  w: number;
  text: string;
};
export type Rect = { x: number; y: number; w: number; h: number };
export type CanvasSection = Rect & { route: string };

export type CanvasLayout = {
  locale: string;
  viewport: string;
  items: CanvasItem[];
  labels: CanvasLabel[];
  sections: CanvasSection[];
  bounds: Rect;
};

/** Écarts du monde, en px CSS de capture. */
export const GAP = {
  column: 360,
  block: 140,
  heading: 44,
  row: 64,
  rowLabel: 20,
  shotLabel: 22,
  shot: 40,
};
/** Les états (petits éléments) sont posés à 200 %. */
export const STATE_SCALE = 2;
export const SECTION_PAD = 56;
const MIN_COLUMN_WIDTH = 480;

export const STATES: [string, string][] = [
  ["rest", "Rest"],
  ["hover", "Hover"],
  ["focus", "Focus"],
  ["active", "Active"],
  ["open", "Open"],
  ["open-hover", "Item hover"],
  ["open-focus", "Item focus"],
  ["open-active", "Item active"],
  ["tooltip", "Tooltip"],
];
const VIEWPORT_ORDER = ["desktop", "mobile"];
const FALLBACK: Record<string, Size> = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
const SCENARIO_FALLBACK: Size = { width: 320, height: 200 };
const STATE_FALLBACK: Size = { width: 60, height: 30 };

/** Taille CSS d'une capture prise en densité `density` (`summary.options.scale`). */
export function cssSize(png: Size | null | undefined, density = 1): Size | null {
  if (!png || !png.width || !png.height) return null;
  const d = density > 0 ? density : 1;
  return { width: png.width / d, height: png.height / d };
}

/** Taille donnée par le JSON, si elle est complète. */
function given(x: { width?: number | null; height?: number | null }): Size | null {
  return x.width && x.height ? { width: x.width, height: x.height } : null;
}

/** Taille posée : JSON, sinon mesurée, sinon repli (la case attend l'image). */
function placed(
  own: Size | null,
  file: string | null | undefined,
  sizeOf: SizeOf,
  scale: number,
  fallback: Size,
) {
  const known = own ?? (file ? sizeOf(file) : null);
  const base = known ?? fallback;
  return {
    sized: known !== null,
    w: Math.max(1, Math.round(base.width * scale)),
    h: Math.max(1, Math.round(base.height * scale)),
  };
}

export type Column = {
  routeKey: string;
  route: string;
  url: string;
  locale: string;
  viewport: string;
  page: PageSource | null;
  scenarios: ScenarioSource[];
  states: StateSource[];
  /** Éléments vus sur cette page mais capturés sur une autre (`alsoOn`), dans l'ordre de capture. */
  also?: StateSource[];
};

function common(col: Column): [string, string][] {
  return [
    ["Route", col.route],
    ["Locale", col.locale],
    ["Viewport", col.viewport],
  ];
}

/** Route, langue et écran de la colonne : priment sur ceux de la source. */
function colBase(col: Column) {
  return { route: col.route, locale: col.locale, viewport: col.viewport };
}

function pageItem(col: Column, p: PageSource, sizeOf: SizeOf): Omit<CanvasItem, "x" | "y"> {
  const notes = [...(p.warnings ?? []), p.error].filter((n): n is string => Boolean(n));
  return {
    kind: "page",
    file: p.file ?? null,
    placeholder: "No image",
    url: p.url ?? col.url,
    title: col.route,
    ...placed(given(p), p.file, sizeOf, 1, FALLBACK[col.viewport] ?? FALLBACK.desktop!),
    scale: 1,
    failed: false,
    info: [
      ["Type", "Full page"],
      ...common(col),
      ["URL", p.url ?? ""],
      ...(notes.length ? ([["Notes", notes.join(" · ")]] as [string, string][]) : []),
    ],
    search: [col.route, col.routeKey, p.url].join(" "),
    context: pageContext({ ...p, ...colBase(col), url: p.url ?? col.url }),
  };
}

type Cell = Omit<CanvasItem, "x" | "y"> & { label: string; source?: StateSource };
type Row = { text: string; cells: Cell[] };

function scenarioRows(col: Column, sizeOf: SizeOf): Row[] {
  return col.scenarios.map((sc) => {
    const failed = sc.status !== "ok";
    return {
      text: failed ? `${sc.title} (failed)` : sc.title,
      cells: sc.steps
        .filter((st): st is ScenarioStepSource & { file: string } => Boolean(st.file))
        .map((st) => {
          const step = st.name || st.label || "";
          return {
            label: step,
            kind: "scenario" as const,
            file: st.file,
            url: sc.url ?? col.url,
            title: `${sc.title} · ${step}`,
            ...placed(given(st), st.file, sizeOf, 1, SCENARIO_FALLBACK),
            scale: 1,
            failed,
            info: [
              ["Type", "Scenario"],
              ...common(col),
              ["Scenario", sc.title],
              ["Name", sc.name],
              ["Step", step],
              ["Status", sc.status],
              ...(sc.error ? ([["Error", sc.error]] as [string, string][]) : []),
            ],
            search: [col.route, sc.name, sc.title, st.name, st.label].join(" "),
            context: scenarioContext({ ...sc, ...colBase(col), url: sc.url ?? col.url }, st),
          };
        }),
    };
  });
}

function stateRows(col: Column, sizeOf: SizeOf): Row[] {
  return col.states.map((it) => {
    // Case sans image (« pas de changement ») : même taille que le repos.
    const rest = it.states.rest;
    const restSize = rest ? (given(rest) ?? (rest.file ? sizeOf(rest.file) : null)) : null;
    const fallback = restSize ?? STATE_FALLBACK;
    return {
      text: it.text ? `${it.label} · “${it.text}”` : it.label,
      cells: STATES.flatMap(([key, name]): Cell[] => {
        const s = it.states[key];
        if (!s) return [];
        const file = s.file ?? null;
        const p = placed(file ? given(s) : null, file, sizeOf, STATE_SCALE, fallback);
        return [
          {
            label: name,
            source: it,
            kind: "state",
            file,
            placeholder: s.same ? "No visual change" : (s.note ?? "Not captured"),
            url: it.page?.url ?? col.url,
            title: `${it.label} · ${name}`,
            ...p,
            // Case vide : taille du repos, donc connue dès que le repos l'est.
            sized: file ? p.sized : true,
            scale: STATE_SCALE,
            failed: false,
            info: [
              ["Type", "Interaction state"],
              ...common(col),
              ["Component", it.component],
              ["Label", it.label],
              ...(it.text ? ([["Text", it.text]] as [string, string][]) : []),
              ...(it.frame ? ([["Frame", it.frame]] as [string, string][]) : []),
              ["State", name],
              ...(s.note ? ([["Note", s.note]] as [string, string][]) : []),
              ...(it.alsoOn?.length
                ? ([["Also on", it.alsoOn.join(", ")]] as [string, string][])
                : []),
            ],
            search: [col.route, it.component, it.label, it.text, name].join(" "),
            context: stateContext(
              { ...it, ...colBase(col), page: { route: col.route, url: it.page?.url ?? col.url } },
              name,
              s,
            ),
          },
        ];
      }),
    };
  });
}

/**
 * Rangées « Also here » : l'image de repos de l'élément, capturé sur une autre page.
 * Le contexte copié reste celui de l'original, avec une note sur la page d'ici.
 */
function alsoRows(col: Column, sizeOf: SizeOf): Row[] {
  return (col.also ?? []).map((it) => {
    const rest = it.states.rest;
    const file = rest?.file ?? null;
    const p = placed(rest && file ? given(rest) : null, file, sizeOf, STATE_SCALE, STATE_FALLBACK);
    const on = it.page?.route ?? "";
    const base = stateContext(
      { ...it, page: { route: on, url: it.page?.url ?? "" } },
      "Rest",
      rest ?? { note: "Not captured" },
    );
    return {
      text: it.text ? `${it.label} · “${it.text}”` : it.label,
      cells: [
        {
          label: `Captured on ${on}`,
          source: it,
          kind: "state",
          file,
          placeholder: rest?.same ? "No visual change" : (rest?.note ?? "Not captured"),
          url: it.page?.url ?? col.url,
          title: `${it.label} · Also here`,
          ...p,
          sized: file ? p.sized : true,
          scale: STATE_SCALE,
          failed: false,
          info: [
            ["Type", "Also here"],
            ...common(col),
            ["Component", it.component],
            ["Label", it.label],
            ...(it.text ? ([["Text", it.text]] as [string, string][]) : []),
            ["Captured on", on],
          ],
          search: [col.route, it.component, it.label, it.text].join(" "),
          context: { ...base, warnings: [...(base.warnings ?? []), `Also on: ${col.route}`] },
        },
      ],
    };
  });
}

type PendingLabel = Omit<CanvasLabel, "w"> & { w?: number };

/** Rangée : libellé, puis captures côte à côte avec leur nom au-dessus. Rend le y suivant. */
function layoutRow(
  row: Row,
  x0: number,
  y: number,
  labels: PendingLabel[],
  add: (item: CanvasItem, source?: StateSource) => void,
): number {
  labels.push({ kind: "r", x: x0, y, text: row.text });
  const top = y + GAP.rowLabel + GAP.shotLabel;
  let x = x0;
  let maxH = 0;
  for (const { label, source, ...cell } of row.cells) {
    labels.push({ kind: "s", x, y: top - 6, text: label, w: cell.w + GAP.shot - 8 });
    add({ ...cell, x, y: top }, source);
    x += cell.w + GAP.shot;
    maxH = Math.max(maxH, cell.h);
  }
  return top + maxH + GAP.row;
}

function layoutBlock(
  heading: string,
  rows: Row[],
  x0: number,
  y: number,
  labels: PendingLabel[],
  add: (item: CanvasItem, source?: StateSource) => void,
): number {
  if (!rows.length) return y;
  labels.push({ kind: "h", x: x0, y, text: `${heading} (${rows.length})` });
  let next = y + GAP.heading;
  for (const row of rows) next = layoutRow(row, x0, next, labels, add);
  return next - GAP.row + GAP.block;
}

/** Lien d'une capture d'état vers son élément : `also` pour une rangée « Also here ». */
type Link = { item: CanvasItem; source: StateSource; also: boolean };

/**
 * Une colonne (section) : capture pleine page, scénarios, états, puis « Also here ».
 * Rend les images, les libellés, le cadre de la section, sa largeur et les liens des états.
 */
export function layoutColumn(col: Column, x0: number, sizeOf: SizeOf) {
  const items: CanvasItem[] = [];
  const labels: PendingLabel[] = [];
  const links: Link[] = [];
  let right = x0 + MIN_COLUMN_WIDTH;
  let also = false;
  const add = (item: CanvasItem, source?: StateSource) => {
    items.push(item);
    if (source) links.push({ item, source, also });
    right = Math.max(right, item.x + item.w);
  };
  let y = 0;
  if (col.page) {
    const page = pageItem(col, col.page, sizeOf);
    add({ ...page, x: x0, y });
    y += page.h + GAP.block;
  }
  y = layoutBlock("Scenarios", scenarioRows(col, sizeOf), x0, y, labels, add);
  y = layoutBlock("Interaction states", stateRows(col, sizeOf), x0, y, labels, add);
  also = true;
  y = layoutBlock("Also here", alsoRows(col, sizeOf), x0, y, labels, add);
  const bottom = Math.max(y - GAP.block, 0);
  const width = right - x0;
  // Titre au-dessus du cadre, comme le nom d'un frame Figma.
  labels.unshift({ kind: "t", x: x0 - SECTION_PAD, y: -SECTION_PAD - 10, text: col.route });
  const done: CanvasLabel[] = labels.map((l) => ({
    ...l,
    w: l.w ?? (l.kind === "t" ? width + 2 * SECTION_PAD : width),
  }));
  const section: Rect = {
    x: x0 - SECTION_PAD,
    y: -SECTION_PAD,
    w: width + 2 * SECTION_PAD,
    h: bottom + 2 * SECTION_PAD,
  };
  return { items, labels: done, section, width, links };
}

function byOrder(order: string[]) {
  return (a: string, b: string) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  };
}

type Sources = {
  results: PageSource[];
  scenarios: ScenarioSource[];
  states: (StateSource & { page: NonNullable<StateSource["page"]> })[];
};

/**
 * Colonnes d'une langue et d'un écran. Ordre de capture (`order`) : pendant une capture en
 * direct, une nouvelle route s'ajoute à droite, les autres ne bougent pas. Sans `order` :
 * ordre alphabétique. Les états restent dans l'ordre de capture : ajoutés en bas.
 */
function columnsFor(locale: string, viewport: string, sources: Sources, order: string[]): Column[] {
  const cols = new Map<string, Column>();
  const col = (routeKey: string, route: string, url: string): Column => {
    let c = cols.get(routeKey);
    if (!c) {
      c = { routeKey, route, url, locale, viewport, page: null, scenarios: [], states: [] };
      cols.set(routeKey, c);
    }
    return c;
  };
  const match = (x: { locale: string; viewport: string }) =>
    x.locale === locale && x.viewport === viewport;
  for (const r of sources.results.filter(match)) col(r.routeKey, r.route, r.url).page = r;
  for (const s of sources.scenarios.filter(match))
    col(s.routeKey, s.route, s.url ?? "").scenarios.push(s);
  const states = sources.states.filter(match);
  for (const it of states) col(it.page.routeKey, it.page.route, it.page.url ?? "").states.push(it);
  // Après les colonnes : une page sans colonne (route non capturée) n'en crée pas.
  for (const it of states)
    for (const key of new Set(it.alsoOn ?? [])) {
      const c = cols.get(key);
      if (c && key !== it.page.routeKey) (c.also ??= []).push(it);
    }
  const rank = (c: Column) => {
    const i = order.indexOf(c.routeKey);
    return i < 0 ? order.length : i;
  };
  return [...cols.values()].sort((a, b) => rank(a) - rank(b) || a.route.localeCompare(b.route));
}

/** Disposition d'une langue et d'un écran : sections côte à côte, de gauche à droite. */
export function layoutCanvas(columns: Column[], sizeOf: SizeOf) {
  const items: CanvasItem[] = [];
  const labels: CanvasLabel[] = [];
  const sections: CanvasSection[] = [];
  const links: Link[] = [];
  let x = 0;
  for (const c of columns) {
    const col = layoutColumn(c, x, sizeOf);
    items.push(...col.items);
    links.push(...col.links);
    labels.push(...col.labels);
    sections.push({ ...col.section, route: c.route });
    x += col.width + GAP.column;
  }
  // « Also here » vers l'original : sa première case (le repos), même dans une colonne à droite.
  const index = new Map(items.map((it, i) => [it, i]));
  const first = new Map<StateSource, number>();
  for (const l of links)
    if (!l.also && !first.has(l.source)) first.set(l.source, index.get(l.item)!);
  for (const l of links) if (l.also) l.item.origin = first.get(l.source);
  const minX = Math.min(0, ...sections.map((s) => s.x));
  const minY = Math.min(0, ...sections.map((s) => s.y));
  const maxX = Math.max(1, ...sections.map((s) => s.x + s.w));
  const maxY = Math.max(1, ...sections.map((s) => s.y + s.h));
  return { items, labels, sections, bounds: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
}

/** Toutes les dispositions (une par langue et par écran), dans l'ordre des langues puis desktop, mobile. */
export function buildCanvasData(
  { results = [], scenarios = [], states = [], locales = [], order = [] }: CanvasSources,
  sizeOf: SizeOf,
): CanvasLayout[] {
  const sources: Sources = {
    results,
    scenarios,
    states: states.filter((s): s is Sources["states"][number] => Boolean(s.page)),
  };
  const combos = new Map<string, { locale: string; viewport: string }>();
  for (const x of [...results, ...scenarios, ...sources.states])
    combos.set(`${x.locale}|${x.viewport}`, { locale: x.locale, viewport: x.viewport });
  const localeSort = byOrder(locales);
  const viewportSort = byOrder(VIEWPORT_ORDER);
  return [...combos.values()]
    .sort((a, b) => localeSort(a.locale, b.locale) || viewportSort(a.viewport, b.viewport))
    .map((c) => ({
      ...c,
      ...layoutCanvas(columnsFor(c.locale, c.viewport, sources, order), sizeOf),
    }));
}

/** Taille en texte pour le panneau (taille CSS, densité, agrandissement). */
export function sizeText(
  item: Pick<CanvasItem, "w" | "h" | "scale" | "sized">,
  density: number,
): string {
  if (!item.sized) return "unknown";
  const w = Math.round(item.w / item.scale);
  const h = Math.round(item.h / item.scale);
  const dpr = density === 1 ? "" : `, density ${density}`;
  const shown = item.scale === 1 ? "" : ` (shown at ${item.scale * 100} %)`;
  return `${w} × ${h} px${dpr}${shown}`;
}

/** URL d'un fichier du rapport (voir libs/report-source). */
export function fileUrl(file: string): string {
  return hasEmbeddedData() ? encoded(file) : `/atlas/${encoded(file)}`;
}

// Même règle que libs/report-source (sans import : ce fichier reste pur, testé hors de Next).
const encoded = (file: string) => file.split("/").map(encodeURIComponent).join("/");
function hasEmbeddedData(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as { __ATLAS_DATA__?: unknown }).__ATLAS_DATA__)
  );
}
