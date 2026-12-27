import { createHash } from "node:crypto";

import type {
  StatesItem,
  StatesJson,
  StatesPage,
  StatesPageRef,
} from "../../report/states-types.js";
import { toSlug } from "../../utils/slug.js";
import type { Job } from "../jobs.js";
import type { Collected } from "./collect.js";

export type Rect = { x: number; y: number; width: number; height: number };
export type Viewport = { width: number; height: number };

/**
 * Types capturés d'un rapport : `locale|viewport|clé` → élément de states.json, et bilans des pages.
 * `opened` : déclencheurs déjà ouverts (`locale|viewport|clé|texte`), un clic par texte sur le run.
 */
export type StatesStore = {
  items: Map<string, StatesItem>;
  pages: Map<string, StatesPage>;
  opened: Set<string>;
};

// Un magasin par dossier de rapport : les workers d'un même run le partagent, deux runs non.
const stores = new Map<string, StatesStore>();

export function storeFor(outDir: string): StatesStore {
  let store = stores.get(outDir);
  if (!store) {
    store = { items: new Map(), pages: new Map(), opened: new Set() };
    stores.set(outDir, store);
  }
  return store;
}

type ItemAt = Pick<StatesItem, "persona" | "locale" | "viewport" | "key">;

/** Id d'un type dans un rapport : une persona voit d'autres éléments (droits, offre). */
const typeId = (at: ItemAt) => `${at.persona ?? ""}|${at.locale}|${at.viewport}|${at.key}`;

/** Id d'un type sur une page précise. */
export const pageItemId = (at: ItemAt & Pick<StatesItem, "page">) =>
  `${typeId(at)}|${at.page.routeKey}`;

/**
 * Id d'un élément de states.json : un par type, plus un par page pour ceux pris à la demande
 * (`variants`). Incomplets, ils ne comptent pas comme l'exemplaire du type.
 */
export const itemId = (at: ItemAt & Pick<StatesItem, "page" | "variants">) =>
  at.variants ? pageItemId(at) : typeId(at);

/** Types déjà capturés sur d'autres pages du rapport : notés « vu aussi sur », pas repris. */
export function seedStates(outDir: string, items: StatesItem[]): void {
  const store = storeFor(outDir);
  for (const item of items) store.items.set(itemId(item), item);
}

/** Contenu actuel de states.json, sans oublier le magasin (run en cours). */
export function peekStates(outDir: string): StatesJson {
  const store = stores.get(outDir);
  return { items: [...(store?.items.values() ?? [])], pages: [...(store?.pages.values() ?? [])] };
}

/** Contenu de states.json, et oubli du magasin (fin du run). */
export function takeStates(outDir: string): StatesJson {
  const store = stores.get(outDir);
  stores.delete(outDir);
  return { items: [...(store?.items.values() ?? [])], pages: [...(store?.pages.values() ?? [])] };
}

export type Verdict = { kind: "seen" } | { kind: "skipped" } | { kind: "new"; entry: StatesItem };

/**
 * Classe un élément repéré. Type déjà capturé (même langue, même écran) : noté « vu aussi sur ».
 * Limite atteinte (`full`) : ignoré. Sinon : enregistré, à capturer. `own` : états demandés pour
 * cette page, un type vu ailleurs y est capturé quand même.
 */
export function registerElement(
  store: StatesStore,
  job: Job,
  el: Collected,
  full: boolean,
  own = false,
): Verdict {
  const variants = own ? ({ variants: true } as const) : {};
  const id = itemId({ ...job, key: el.key, page: pageRef(job), ...variants });
  const existing = store.items.get(id);
  if (existing) {
    if (existing.page.routeKey !== job.routeKey && !existing.alsoOn.includes(job.routeKey))
      existing.alsoOn.push(job.routeKey);
    return { kind: "seen" };
  }
  if (full) return { kind: "skipped" };
  const entry: StatesItem = {
    key: el.key,
    file: fileKey(el.label, el.key),
    label: el.label,
    component: el.component,
    text: el.text,
    locale: job.locale,
    viewport: job.viewport,
    ...(job.persona ? { persona: job.persona } : {}),
    page: pageRef(job),
    occurrences: el.occurrences,
    alsoOn: [],
    states: {},
    ...(el.reveal ? { reveal: el.reveal } : {}),
    ...variants,
  };
  store.items.set(id, entry);
  return { kind: "new", entry };
}

export function pageRef(job: Job): StatesPageRef {
  return { route: job.route, routeKey: job.routeKey, url: job.url };
}

/** Bilan d'une page. Une page reprise (retry) remplace son premier bilan. */
export function recordPage(store: StatesStore, page: StatesPage): void {
  store.pages.set(`${page.persona ?? ""}|${page.locale}|${page.viewport}|${page.routeKey}`, page);
}

/** Base des noms de fichier : libellé lisible + empreinte de la clé (deux types au même libellé). */
export function fileKey(label: string, key: string): string {
  const slug = toSlug(label).slice(0, 40) || "element";
  return `${slug}-${createHash("sha1").update(key).digest("hex").slice(0, 6)}`;
}

/** Rectangle entier qui couvre `rects` plus une marge, borné à la fenêtre. Null si trop petit. */
/** Taille minimale d'une capture d'élément (pixels CSS). */
export const MIN_CLIP = { width: 360, height: 200 };
type Size = { width: number; height: number };

/** Élargit [a, b] à `size` au moins, centré, puis décalé pour rester dans [0, max]. */
function widen(a: number, b: number, size: number, max: number): [number, number] {
  if (b - a >= size) return [a, b];
  const center = (a + b) / 2;
  const start = Math.min(Math.max(0, center - size / 2), Math.max(0, max - size));
  return [start, Math.min(max, start + size)];
}

export function clipAround(
  rects: Rect[],
  margin: number,
  viewport: Viewport,
  min: Size = MIN_CLIP,
): Rect | null {
  if (!rects.length) return null;
  let x1 = Math.max(0, Math.min(...rects.map((r) => r.x)) - margin);
  let y1 = Math.max(0, Math.min(...rects.map((r) => r.y)) - margin);
  let x2 = Math.min(viewport.width, Math.max(...rects.map((r) => r.x + r.width)) + margin);
  let y2 = Math.min(viewport.height, Math.max(...rects.map((r) => r.y + r.height)) + margin);
  if (x2 - x1 < 2 || y2 - y1 < 2) return null;
  // Petit élément : zone élargie autour de lui, pour voir où il est dans la page.
  [x1, x2] = widen(x1, x2, min.width, viewport.width);
  [y1, y2] = widen(y1, y2, min.height, viewport.height);
  const x = Math.floor(x1);
  const y = Math.floor(y1);
  return { x, y, width: Math.ceil(x2) - x, height: Math.ceil(y2) - y };
}

// Pixels CSS différents tolérés avant de dire « changement visuel » (anticrénelage, curseur).
const SAME_PIXELS = 2;

/** Différence négligeable : `diff` pixels du PNG, chaque pixel CSS en couvre densité². */
export function isSameRender(diff: number, density: number): boolean {
  return diff <= SAME_PIXELS * density * density;
}
