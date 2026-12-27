import { pageId } from "@core/report/sources-types";
import {
  STATE_KEYS,
  type StateKey,
  type StateShot,
  type StatesItem,
} from "@core/report/states-types";
import { stateContext, type CaptureContext } from "@/libs/capture-context";

export const ALL = "all";

export const STATE_LABELS: Record<StateKey, string> = {
  rest: "Rest",
  hover: "Hover",
  focus: "Focus",
  active: "Pressed",
  checked: "Checked",
  open: "Open",
  "open-hover": "Item hover",
  "open-focus": "Item focus",
  "open-active": "Item pressed",
  popup: "Pop-up",
  tooltip: "Tooltip",
};

/** Élément de states.json avec un identifiant stable pour React et la visionneuse. */
export type Row = StatesItem & { id: string };

export type Filters = {
  page: string;
  component: string;
  viewport: string;
  locale: string;
  /** Persona (compte de test) ; `all` sans personas. */
  persona: string;
  query: string;
};

/** Capture parcourue par la visionneuse. */
export type Shot = {
  id: string;
  file: string;
  width?: number;
  height?: number;
  title: string;
  note?: string;
  /** Page à refaire pour cette image. */
  pageId: string;
  /** Texte de « Copy context » (menu du clic droit). */
  context: CaptureContext;
};

/** Types triés par composant, libellé puis écran. `alsoOn` absent (vieux rapport) : liste vide. */
export function toRows(items: StatesItem[]): Row[] {
  return items
    .map((item) => ({
      ...item,
      alsoOn: item.alsoOn ?? [],
      states: item.states ?? {},
      // Pas l'index : une page refaite change l'ordre, la visionneuse ouverte sauterait ailleurs.
      // Avec la page : un état pris à la demande peut répéter un type capturé sur une autre.
      id: [item.persona, item.locale, item.viewport, item.page.routeKey, item.key].join("|"),
    }))
    .sort(
      (a, b) =>
        a.component.localeCompare(b.component) ||
        a.label.localeCompare(b.label) ||
        a.viewport.localeCompare(b.viewport),
    );
}

/** `skip` ignore un filtre : les compteurs d'un filtre reflètent les autres filtres actifs. */
export function filterRows(rows: Row[], filters: Filters, skip?: keyof Filters): Row[] {
  const query = filters.query.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (skip === "page" ||
        filters.page === ALL ||
        row.page.routeKey === filters.page ||
        row.alsoOn.includes(filters.page)) &&
      (skip === "component" || filters.component === ALL || row.component === filters.component) &&
      (skip === "viewport" || filters.viewport === ALL || row.viewport === filters.viewport) &&
      (skip === "locale" || filters.locale === ALL || row.locale === filters.locale) &&
      (skip === "persona" || filters.persona === ALL || row.persona === filters.persona) &&
      (!query ||
        `${row.label} ${row.text} ${row.page.routeKey} ${row.frame ?? ""}`
          .toLowerCase()
          .includes(query)),
  );
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function groupByComponent(rows: Row[]): [string, Row[]][] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.component, [...(groups.get(row.component) ?? []), row]);
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

/** États présents d'un type, dans l'ordre d'affichage. */
export function statesOf(row: Row): [StateKey, StateShot][] {
  return STATE_KEYS.flatMap((key) => {
    const shot = row.states[key];
    return shot ? [[key, shot] as [StateKey, StateShot]] : [];
  });
}

/** Cadres égalisés dans une ligne : états de l'élément seul, puis menu ouvert (bien plus grand). */
export const groupOf = (state: StateKey) => (state.startsWith("open") ? "open" : "base");

/** Taille commune des cadres d'une ligne, par groupe : la plus grande image (affichée) du groupe. */
export function frameSizes(row: Row): Record<string, { width: number; height: number }> {
  const out: Record<string, { width: number; height: number }> = {};
  for (const [key, shot] of statesOf(row)) {
    if (!shot.file || !shot.width || !shot.height) continue;
    const group = groupOf(key);
    const fitted = fitCell({ width: shot.width, height: shot.height });
    out[group] = {
      width: Math.max(out[group]?.width ?? 0, fitted.width),
      height: Math.max(out[group]?.height ?? 0, fitted.height),
    };
  }
  return out;
}

/** Captures des lignes visibles, dans l'ordre de la page. */
export function shotsOf(rows: Row[]): Shot[] {
  return groupByComponent(rows).flatMap(([, list]) =>
    list.flatMap((row) =>
      statesOf(row).flatMap(([key, shot]) =>
        shot.file
          ? [
              {
                id: shotId(row, key),
                file: shot.file,
                width: shot.width,
                height: shot.height,
                note: shot.note,
                title: shotTitle(row, key),
                pageId: pageOf(row),
                context: shotContext(row, key, shot),
              },
            ]
          : [],
      ),
    ),
  );
}

export const shotId = (row: Row, key: StateKey) => `${row.id}:${key}`;

export const shotTitle = (row: Row, key: StateKey) =>
  `${row.label} · ${STATE_LABELS[key]} · ${row.page.routeKey} · ${row.persona ? `${row.persona} · ` : ""}${row.locale} · ${row.viewport}`;

/** Page du rapport où l'élément a été capturé. */
export const pageOf = (row: Row) => pageId({ ...row, routeKey: row.page.routeKey });

/** Contexte copié d'un état (même format que le canevas). */
export const shotContext = (row: Row, key: StateKey, shot: StateShot) =>
  stateContext(row, STATE_LABELS[key], shot);

// Case d'une ligne : une capture plus grande (menu, écran entier) est réduite, sans déformation.
const CELL_MAX = { width: 480, height: 360 };

/** Taille affichée dans une case : taille CSS, réduite pour tenir dans la case maximale. */
export function fitCell(size: { width: number; height: number }): {
  width: number;
  height: number;
} {
  const ratio = Math.min(1, CELL_MAX.width / size.width, CELL_MAX.height / size.height);
  return { width: Math.round(size.width * ratio), height: Math.round(size.height * ratio) };
}

/** Largeur dans la visionneuse : petite capture (moins de 500 px) agrandie 2× pour voir anneaux et ombres. */
export const viewerWidth = (width: number) => (width < 500 ? width * 2 : width);
