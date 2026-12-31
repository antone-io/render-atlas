/**
 * Disposition du canevas : un monde infini façon Figma, où tout le rapport tient d'un coup.
 * Zone du site (`/projects`) > section par route > blocs. Les pages en grille : une ligne par
 * langue (et compte), une colonne par écran. Dessous, scénarios et états, une bande par vue.
 * Fonctions pures, imports relatifs seulement : testées par Vitest depuis la racine du dépôt.
 * La taille des PNG n'est pas lue au build, elle vient des JSON ou de l'image chargée dans le navigateur.
 */

import {
  pageContext,
  scenarioContext,
  stateContext,
  type CaptureContext,
} from "../../../libs/capture-context.ts";
import { elementTitle } from "../../../libs/element-label.ts";
import type { StateKey } from "../../../../../src/report/states-types.ts";

export type Size = { width: number; height: number };
/** Taille CSS d'une image (`imageKey`), connue ou mesurée ; null si inconnue. */
export type SizeOf = (key: string) => Size | null;

/** Clé d'une image mesurée : refaite dans le même fichier, elle est mesurée de nouveau. */
export function imageKey(file: string, capturedAt?: string): string {
  return capturedAt ? `${file}|${capturedAt}` : file;
}

/** Entrée de `summary.json` (forme minimale : `PageResult` y est assignable). */
export type PageSource = {
  /** Page à refaire pour cette image (`pageId` du rapport). Pareil pour les scénarios et états. */
  pageId?: string;
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url: string;
  file: string | null;
  capturedAt?: string;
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
  capturedAt?: string;
  width?: number | null;
  height?: number | null;
};

export type ScenarioSource = {
  pageId?: string;
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url?: string;
  name: string;
  title: string;
  status: string;
  running?: boolean;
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
  pageId?: string;
  /** Type de l'élément. */
  key?: string;
  label: string;
  component: string;
  text?: string;
  locale: string;
  viewport: string;
  page?: { route: string; routeKey: string; url?: string } | null;
  alsoOn?: string[];
  /** Iframe de l'élément (URL ou nom). */
  frame?: string;
  /** Bouton qui montre cet élément (fenêtre, menu, bulle). */
  shownBy?: { text: string };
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
  /** Stable d'une disposition à l'autre : pendant une capture, l'index change, pas l'id. */
  id: string;
  kind: ItemKind;
  /** Page du rapport d'où vient l'image (la page d'origine pour « Also here »). */
  pageId?: string;
  /** Où la capture est posée (`context` d'une rangée « Also here » : la page d'origine). */
  view: { route: string; locale: string; viewport: string };
  file: string | null;
  /** Date de l'image : dans son adresse, pour montrer une image refaite. */
  capturedAt?: string;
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

/** Libellés : g = zone du site, t = titre de section, h = bloc, v = vue, r = rangée, s = capture. */
export type CanvasLabel = {
  kind: "g" | "t" | "h" | "v" | "r" | "s";
  x: number;
  y: number;
  w: number;
  text: string;
  /** Suite du libellé, en plus discret : texte de l'élément, nombre de captures. */
  detail?: string;
  /** État montré : son icône. */
  state?: StateKey;
};
export type Rect = { x: number; y: number; w: number; h: number };
export type CanvasSection = Rect & { route: string; routeKey: string; items: CanvasItem[] };

export type CanvasLayout = {
  items: CanvasItem[];
  labels: CanvasLabel[];
  sections: CanvasSection[];
  bounds: Rect;
};

/** Écarts du monde, en px CSS de capture. */
export const GAP = {
  /** Entre deux sections : côte à côte, puis d'une ligne à l'autre. */
  column: 360,
  line: 520,
  /** Au-dessus d'une zone du site, à sa gauche, et place de son titre. */
  area: 1800,
  areaLeft: 1000,
  areaTitle: 420,
  /** Entre deux vues d'un bloc, et place du nom de la vue. */
  view: 120,
  viewLabel: 160,
  /** Première vue d'un bloc : plus près du titre, qui parle d'elle. */
  firstView: 120,
  block: 140,
  heading: 44,
  row: 64,
  rowLabel: 28,
  shotLabel: 22,
  shot: 40,
  /** Entre deux éléments d'une même ligne. */
  unit: 96,
};
/** Les états sont posés à 200 % : ce sont de petits éléments. Les grands restent à 100 %. */
export const STATE_SCALE = 2;
const LARGE_STATE = 320;
/** Largeur (CSS) minimale des lignes de scénarios et d'états, et d'un élément (son nom se lit). */
const MIN_FLOW_WIDTH = 1440;
const MIN_UNIT_WIDTH = 240;
/** Hauteur visée des scénarios et des états : au-delà, la section s'élargit au lieu de s'étirer. */
const FLOW_HEIGHT = 10_000;
export const SECTION_PAD = 56;
const MIN_COLUMN_WIDTH = 480;

export const STATES: [StateKey, string][] = [
  ["rest", "Rest"],
  ["hover", "Hover"],
  ["focus", "Focus"],
  ["active", "Active"],
  ["checked", "Checked"],
  ["open", "Open"],
  ["open-hover", "Item hover"],
  ["open-focus", "Item focus"],
  ["open-active", "Item active"],
  ["popup", "Pop-up"],
  ["tooltip", "Tooltip"],
];
const VIEWPORT_ORDER = ["desktop", "tablet", "mobile"];
/** Sections par ligne : au moins ce nombre, même pour un petit rapport. */
const MIN_PER_LINE = 4;
const FALLBACK: Record<string, Size> = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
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

function stateScale(rest: Size | null): number {
  return rest && rest.width > LARGE_STATE ? 1 : STATE_SCALE;
}

/** Taille posée : JSON, sinon mesurée, sinon repli (la case attend l'image). */
function placed(
  own: Size | null,
  key: string | null | undefined,
  sizeOf: SizeOf,
  scale: number,
  fallback: Size,
) {
  const known = own ?? (key ? sizeOf(key) : null);
  const base = known ?? fallback;
  return {
    sized: known !== null,
    w: Math.max(1, Math.round(base.width * scale)),
    h: Math.max(1, Math.round(base.height * scale)),
  };
}

/** Une route dans une vue (une langue, un écran). */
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

/** Capture pas encore posée : ni place, ni vue, ni id. */
type Draft = Omit<CanvasItem, "id" | "view" | "x" | "y">;

function pageItem(col: Column, p: PageSource, sizeOf: SizeOf): Draft {
  const notes = [...(p.warnings ?? []), p.error].filter((n): n is string => Boolean(n));
  return {
    kind: "page",
    pageId: p.pageId,
    file: p.file ?? null,
    capturedAt: p.capturedAt,
    placeholder: "No image",
    url: p.url ?? col.url,
    title: col.route,
    ...placed(
      given(p),
      p.file && imageKey(p.file, p.capturedAt),
      sizeOf,
      1,
      FALLBACK[col.viewport] ?? FALLBACK.desktop!,
    ),
    scale: 1,
    failed: false,
    info: [
      ["Type", "Full page"],
      ...common(col),
      ["URL", p.url ?? ""],
      ...(notes.length ? ([["Notes", notes.join(" · ")]] as [string, string][]) : []),
    ],
    search: [col.route, col.routeKey, p.url, col.locale, col.viewport].join(" "),
    context: pageContext({ ...p, ...colBase(col), url: p.url ?? col.url }),
  };
}

type Cell = Draft & { label: string; state?: StateKey; source?: StateSource };
type Row = { text: string; detail?: string; cells: Cell[] };

function scenarioRows(col: Column, sizeOf: SizeOf): Row[] {
  return col.scenarios.map((sc) => {
    // En cours : son statut n'est pas encore le sien.
    const failed = sc.status !== "ok" && !sc.running;
    return {
      text: failed ? `${sc.title} (failed)` : sc.title,
      cells: sc.steps
        .filter((st): st is ScenarioStepSource & { file: string } => Boolean(st.file))
        .map((st) => {
          const step = st.name || st.label || "";
          return {
            label: step,
            kind: "scenario" as const,
            pageId: sc.pageId,
            file: st.file,
            capturedAt: st.capturedAt,
            url: sc.url ?? col.url,
            title: `${sc.title} · ${step}`,
            ...placed(given(st), imageKey(st.file, st.capturedAt), sizeOf, 1, SCENARIO_FALLBACK),
            scale: 1,
            failed,
            info: [
              ["Type", "Scenario"],
              ...common(col),
              ["Scenario", sc.title],
              ["Name", sc.name],
              ["Step", step],
              ["Status", sc.running ? "running" : sc.status],
              ...(sc.error ? ([["Error", sc.error]] as [string, string][]) : []),
            ],
            search: [
              col.route,
              sc.name,
              sc.title,
              st.name,
              st.label,
              col.locale,
              col.viewport,
            ].join(" "),
            context: scenarioContext({ ...sc, ...colBase(col), url: sc.url ?? col.url }, st),
          };
        }),
    };
  });
}

/** Nom de l'élément, puis ce qui aide à le reconnaître. */
function rowTitle(it: StateSource): Pick<Row, "text" | "detail"> {
  const { name, detail } = elementTitle(it);
  return { text: name, ...(detail ? { detail } : {}) };
}

function stateRows(col: Column, sizeOf: SizeOf): Row[] {
  return col.states.map((it) => {
    // Case sans image (« pas de changement ») : même taille que le repos.
    // Une fenêtre n'a pas de repos : elle donne la taille de sa rangée.
    const rest = it.states.rest ?? it.states.popup;
    const restSize = rest ? (given(rest) ?? (rest.file ? sizeOf(rest.file) : null)) : null;
    const fallback = restSize ?? STATE_FALLBACK;
    const scale = stateScale(restSize);
    return {
      ...rowTitle(it),
      cells: STATES.flatMap(([key, name]): Cell[] => {
        const s = it.states[key];
        if (!s) return [];
        const file = s.file ?? null;
        const p = placed(file ? given(s) : null, file, sizeOf, scale, fallback);
        return [
          {
            label: name,
            state: key,
            source: it,
            kind: "state",
            pageId: it.pageId,
            file,
            placeholder: s.same ? "No visual change" : (s.note ?? "Not captured"),
            url: it.page?.url ?? col.url,
            title: `${it.label} · ${name}`,
            ...p,
            // Case vide : taille du repos, donc connue dès que le repos l'est.
            sized: file ? p.sized : true,
            scale,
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
            search: [
              col.route,
              it.component,
              it.label,
              it.text,
              name,
              col.locale,
              col.viewport,
            ].join(" "),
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
    const rest = it.states.rest ?? it.states.popup;
    const file = rest?.file ?? null;
    const size = rest && file ? (given(rest) ?? sizeOf(file)) : null;
    const scale = stateScale(size);
    const p = placed(size, file, sizeOf, scale, STATE_FALLBACK);
    const on = it.page?.route ?? "";
    const base = stateContext(
      { ...it, page: { route: on, url: it.page?.url ?? "" } },
      it.states.popup ? "Pop-up" : "Rest",
      rest ?? { note: "Not captured" },
    );
    return {
      ...rowTitle(it),
      cells: [
        {
          label: `Captured on ${on}`,
          source: it,
          kind: "state",
          pageId: it.pageId,
          file,
          placeholder: rest?.same ? "No visual change" : (rest?.note ?? "Not captured"),
          url: it.page?.url ?? col.url,
          title: `${it.label} · Also here`,
          ...p,
          sized: file ? p.sized : true,
          scale,
          failed: false,
          info: [
            ["Type", "Also here"],
            ...common(col),
            ["Component", it.component],
            ["Label", it.label],
            ...(it.text ? ([["Text", it.text]] as [string, string][]) : []),
            ["Captured on", on],
          ],
          search: [col.route, it.component, it.label, it.text, col.locale, col.viewport].join(" "),
          context: { ...base, warnings: [...(base.warnings ?? []), `Also on: ${col.route}`] },
        },
      ],
    };
  });
}

/** Lien d'une capture d'état vers son élément : `also` pour une rangée « Also here ». */
type Link = { item: CanvasItem; source: StateSource; also: boolean };

/** Captures et libellés d'une vue dans un bloc, posés à partir de (0, 0). */
type Piece = { col: Column; items: CanvasItem[]; labels: CanvasLabel[]; links: Link[] } & Size;

/** Dossier d'une page rafraîchie : retiré de l'id, sa sélection survit à la nouvelle image. */
const REFRESHED = /^_refresh\/[^/]+\//;

function place(col: Column, draft: Draft, x: number, y: number): CanvasItem {
  const file = draft.file?.replace(REFRESHED, "") ?? null;
  const id = [draft.kind, col.locale, col.viewport, col.routeKey, draft.title, file].join("|");
  return { ...draft, id, view: colBase(col), x, y };
}

function pagePiece(col: Column, page: PageSource, sizeOf: SizeOf): Piece {
  const item = place(col, pageItem(col, page, sizeOf), 0, 0);
  return { col, items: [item], labels: [], links: [], width: item.w, height: item.h };
}

/**
 * Éléments à la suite, comme des mots dans un paragraphe de largeur `max` : le nom de l'élément,
 * puis ses captures côte à côte. Un élément trop large va à la ligne entre deux captures.
 */
function flowPiece(col: Column, rows: Row[], max: number, also: boolean): Piece {
  const items: CanvasItem[] = [];
  const labels: CanvasLabel[] = [];
  const links: Link[] = [];
  let width = 0;
  let x0 = 0;
  let y = 0;
  let lineH = 0;
  for (const row of rows) {
    const cellsW = row.cells.reduce((sum, c) => sum + c.w + GAP.shot, -GAP.shot);
    const unitW = Math.min(max, Math.max(MIN_UNIT_WIDTH, cellsW));
    if (x0 > 0 && x0 + unitW > max) {
      x0 = 0;
      y += lineH + GAP.row;
      lineH = 0;
    }
    labels.push({ kind: "r", x: x0, y, w: unitW, text: row.text, detail: row.detail });
    let x = x0;
    let top = y + GAP.rowLabel + GAP.shotLabel;
    let maxH = 0;
    for (const { label, state, source, ...draft } of row.cells) {
      if (x > x0 && x + draft.w > x0 + unitW) {
        x = x0;
        top += maxH + GAP.shot + GAP.shotLabel;
        maxH = 0;
      }
      labels.push({ kind: "s", x, y: top - 6, w: draft.w + GAP.shot - 8, text: label, state });
      const item = place(col, draft, x, top);
      items.push(item);
      if (source) links.push({ item, source, also });
      width = Math.max(width, x + draft.w);
      x += draft.w + GAP.shot;
      maxH = Math.max(maxH, draft.h);
    }
    width = Math.max(width, x0 + unitW);
    lineH = Math.max(lineH, top + maxH - y);
    x0 += unitW + GAP.unit;
  }
  return { col, items, labels, links, width, height: y + lineH };
}

/**
 * Largeur des lignes : un multiple entier de `base` (celle des pages), pour ne changer que de
 * temps en temps en direct. Assez large pour rester sous `FLOW_HEIGHT`, ou au plus un carré.
 */
function flowWidth(rows: Row[], base: number): number {
  const area = rows.reduce((sum, row) => {
    const w = row.cells.reduce((n, c) => n + c.w + GAP.shot, 0);
    const h = Math.max(0, ...row.cells.map((c) => c.h));
    return (
      sum + (Math.max(MIN_UNIT_WIDTH, w) + GAP.unit) * (h + GAP.rowLabel + GAP.shotLabel + GAP.row)
    );
  }, 0);
  const height = area / base;
  return base * Math.max(1, Math.ceil(Math.min(height / FLOW_HEIGHT, Math.sqrt(height / base))));
}

/** Ce qui change d'une vue à l'autre dans le rapport : seul cela est écrit au-dessus des vues. */
export type Varies = { locale: boolean; viewport: boolean };

/** Nom d'une vue : « mobile · fr · admin ». L'écran d'abord : la fin est coupée si c'est étroit. */
export function viewName(view: { locale: string; viewport: string }, varies: Varies): string {
  return [varies.viewport && view.viewport, varies.locale && view.locale]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Une section : toutes les vues d'une route (`cols`, dans l'ordre voulu). Les pages en grille,
 * pour comparer langues et écrans d'un coup d'œil, puis une bande par vue dans chaque bloc.
 */
export function layoutSection(
  cols: Column[],
  x0: number,
  y0: number,
  sizeOf: SizeOf,
  varies: Varies,
) {
  const items: CanvasItem[] = [];
  const labels: CanvasLabel[] = [];
  const links: Link[] = [];
  const named = varies.locale || varies.viewport;
  let width = MIN_COLUMN_WIDTH;
  let y = y0;

  /** Pose une vue dans la section, son nom `above` px au-dessus. */
  const put = (piece: Piece, x: number, w: number, above: number) => {
    if (named) labels.push({ kind: "v", x, y: y - above, w, text: viewName(piece.col, varies) });
    for (const it of piece.items) {
      it.x += x;
      it.y += y;
      items.push(it);
    }
    for (const l of piece.labels) labels.push({ ...l, x: l.x + x, y: l.y + y });
    links.push(...piece.links);
    width = Math.max(width, x + piece.width - x0);
  };

  const pages = cols.flatMap((col) => (col.page ? [pagePiece(col, col.page, sizeOf)] : []));
  if (pages.length) {
    const columnW = new Map<string, number>();
    // Colonnes dans l'ordre des vues ; `cols` les donne langue par langue.
    for (const { col, width: w } of pages)
      columnW.set(col.viewport, Math.max(columnW.get(col.viewport) ?? 0, w));
    const columns = [...columnW].sort((a, b) => byOrder(VIEWPORT_ORDER)(a[0], b[0]));
    for (const locale of new Set(pages.map((p) => p.col.locale))) {
      const line = pages.filter((p) => p.col.locale === locale);
      if (named) y += GAP.viewLabel;
      let x = x0;
      for (const [viewport, w] of columns) {
        const piece = line.find((p) => p.col.viewport === viewport);
        if (piece) put(piece, x, w, 14);
        x += w + GAP.view;
      }
      y += Math.max(...line.map((p) => p.height));
    }
    y += GAP.block;
  }

  const blocks = [
    { heading: "Scenarios", rowsOf: scenarioRows, also: false },
    { heading: "Interaction states", rowsOf: stateRows, also: false },
    { heading: "Also here", rowsOf: alsoRows, also: true },
  ]
    .map(({ rowsOf, ...block }) => ({
      ...block,
      views: cols.map((col) => ({ col, rows: rowsOf(col, sizeOf) })).filter((v) => v.rows.length),
    }))
    .filter((block) => block.views.length);
  const flowW = flowWidth(
    blocks.flatMap((block) => block.views.flatMap((v) => v.rows)),
    Math.max(width, MIN_FLOW_WIDTH),
  );
  for (const { heading, also, views } of blocks) {
    const count = views.reduce((n, v) => n + v.rows.length, 0);
    labels.push({ kind: "h", x: x0, y, w: 0, text: heading, detail: String(count) });
    y += GAP.heading;
    for (const [i, v] of views.entries()) {
      const piece = flowPiece(v.col, v.rows, flowW, also);
      if (named) y += i ? GAP.viewLabel : GAP.firstView;
      // Plus haut : le nom du premier élément est lui aussi au-dessus de la bande.
      put(piece, x0, piece.width, 64);
      y += piece.height;
    }
    y += GAP.block;
  }

  for (const l of labels) if (l.kind === "h") l.w = width;
  const { route, routeKey } = cols[0]!;
  const section: CanvasSection = {
    route,
    routeKey,
    items,
    x: x0 - SECTION_PAD,
    y: y0 - SECTION_PAD,
    w: width + 2 * SECTION_PAD,
    h: Math.max(y - GAP.block - y0, 0) + 2 * SECTION_PAD,
  };
  // Titre au-dessus du cadre, comme le nom d'un frame Figma.
  labels.unshift({ kind: "t", x: section.x, y: section.y - 10, w: section.w, text: route });
  return { items, labels, links, section, width };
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
 * Les routes d'une vue (une langue, un écran), avec leurs captures. Les états restent dans
 * l'ordre de capture : pendant une capture en direct, les nouveaux s'ajoutent en bas.
 */
function columnsFor(locale: string, viewport: string, sources: Sources): Column[] {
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
      // Page avec sa propre capture du type (`variants`) : elle suffit.
      const own = it.key !== undefined && c?.states.some((s) => s.key === it.key);
      if (c && !own && key !== it.page.routeKey) (c.also ??= []).push(it);
    }
  return [...cols.values()];
}

/** Premier segment d'une route : sa zone du site. */
const areaOf = (routeKey: string) => routeKey.split("/")[0]!;

const OTHER = "Other pages";

/**
 * Zones du site : les routes qui partagent leur premier segment, dans l'ordre de capture. Les
 * routes seules (accueil, connexion) vont ensemble. Lu sur toutes les routes prévues (`planned`) :
 * pendant une capture, une route ne change pas de zone quand ses voisines arrivent.
 */
function areasOf(routes: Column[][], planned: string[]) {
  const size = new Map<string, number>();
  for (const key of new Set([...planned, ...routes.map((r) => r[0]!.routeKey)]))
    size.set(areaOf(key), (size.get(areaOf(key)) ?? 0) + 1);
  const alone = [...size.values()].filter((n) => n === 1).length;
  /** `size` : routes prévues dans la zone. */
  const areas = new Map<string, { size: number; routes: Column[][] }>();
  for (const r of routes) {
    const area = areaOf(r[0]!.routeKey);
    const n = size.get(area) ?? 1;
    const name = n > 1 ? `/${area}` : OTHER;
    const found = areas.get(name);
    if (found) found.routes.push(r);
    else areas.set(name, { size: n > 1 ? n : alone, routes: [r] });
  }
  return areas;
}

/** Tout le rapport dans un seul monde ; null sans capture. */
export function buildCanvas(
  { results = [], scenarios = [], states = [], locales = [], order = [] }: CanvasSources,
  sizeOf: SizeOf,
): CanvasLayout | null {
  const sources: Sources = {
    results,
    scenarios,
    states: states.filter((s): s is Sources["states"][number] => Boolean(s.page)),
  };
  // Vues du rapport, dans l'ordre des langues puis des écrans.
  const views = new Map<string, { locale: string; viewport: string }>();
  for (const x of [...results, ...scenarios, ...sources.states])
    views.set(`${x.locale}|${x.viewport}`, { locale: x.locale, viewport: x.viewport });
  const localeSort = byOrder(locales);
  const viewportSort = byOrder(VIEWPORT_ORDER);
  const sorted = [...views.values()].sort(
    (a, b) => localeSort(a.locale, b.locale) || viewportSort(a.viewport, b.viewport),
  );
  if (!sorted.length) return null;
  const varies: Varies = {
    locale: new Set(sorted.map((v) => v.locale)).size > 1,
    viewport: new Set(sorted.map((v) => v.viewport)).size > 1,
  };

  // Les colonnes de chaque vue, regroupées par route.
  const byRoute = new Map<string, Column[]>();
  for (const v of sorted)
    for (const c of columnsFor(v.locale, v.viewport, sources)) {
      const cols = byRoute.get(c.routeKey);
      if (cols) cols.push(c);
      else byRoute.set(c.routeKey, [c]);
    }
  const position = new Map(order.map((key, i) => [key, i]));
  const rank = (cols: Column[]) => position.get(cols[0]!.routeKey) ?? order.length;
  const routes = [...byRoute.values()].sort(
    (a, b) => rank(a) - rank(b) || a[0]!.route.localeCompare(b[0]!.route),
  );

  const items: CanvasItem[] = [];
  const labels: CanvasLabel[] = [];
  const sections: CanvasSection[] = [];
  const links: Link[] = [];
  const areas = areasOf(routes, order);
  // Compté sur ce qui est prévu, pas sur les tailles : les lignes ne changent pas en direct. Plus
  // une section a de vues l'une sous l'autre, plus la ligne est longue : le monde reste équilibré.
  const planned = Math.max(order.length, routes.length);
  const rows = Math.max(locales.length, new Set(sorted.map((v) => v.locale)).size);
  const tall = Math.max(1, (rows * 1.5) / new Set(sorted.map((v) => v.viewport)).size);
  const perLine = Math.max(MIN_PER_LINE, Math.ceil(Math.sqrt(planned * tall)));
  // Lignes de sections. Une zone reste groupée : si elle ne tient pas à la suite, elle va à la ligne.
  let x = 0;
  let y = 0;
  let bottom = 0;
  let inLine = 0;
  const nextLine = (gap: number) => {
    x = 0;
    y = bottom + gap;
    inLine = 0;
  };
  for (const [name, area] of areas) {
    if (inLine && inLine + area.size > perLine) nextLine(GAP.area);
    else if (inLine) x += GAP.areaLeft;
    const title: CanvasLabel = {
      kind: "g",
      x: x - SECTION_PAD,
      y: y - GAP.areaTitle,
      w: 0,
      text: name,
    };
    if (areas.size > 1) labels.push(title);
    for (const cols of area.routes) {
      if (inLine === perLine) nextLine(GAP.line);
      const s = layoutSection(cols, x, y, sizeOf, varies);
      for (const it of s.items) items.push(it);
      for (const l of s.labels) labels.push(l);
      for (const l of s.links) links.push(l);
      sections.push(s.section);
      x += s.width + GAP.column;
      title.w = Math.max(title.w, x - title.x);
      bottom = Math.max(bottom, s.section.y + s.section.h);
      inLine++;
    }
    // Zone sur plusieurs lignes : la suivante n'a pas la place de son titre à côté de la dernière.
    if (area.routes.length > perLine) inLine = perLine;
  }

  // Même élément capturé deux fois sous le même nom, sans image : ids à départager.
  const used = new Map<string, number>();
  for (const it of items) {
    const n = used.get(it.id) ?? 0;
    used.set(it.id, n + 1);
    if (n) it.id = `${it.id}#${n}`;
  }
  // « Also here » vers l'original : sa première case (le repos), même dans une section à droite.
  const index = new Map(items.map((it, i) => [it, i]));
  const first = new Map<StateSource, number>();
  for (const l of links)
    if (!l.also && !first.has(l.source)) first.set(l.source, index.get(l.item)!);
  for (const l of links) if (l.also) l.item.origin = first.get(l.source);

  const right = Math.max(...sections.map((s) => s.x + s.w));
  // Le titre de la première zone est au-dessus des sections : il compte dans « tout voir ».
  const top = areas.size > 1 ? -GAP.areaTitle : -SECTION_PAD;
  const bounds = { x: -SECTION_PAD, y: top, w: right + SECTION_PAD, h: bottom - top };
  return { items, labels, sections, bounds };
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
