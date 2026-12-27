"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { CircleCheck, ImageOff } from "lucide-react";
import type { Summary } from "@core/report/types";
import { CaptureMenu } from "@/components/capture-menu/capture-menu";
import { useStale } from "@/components/stale/stale-context";
import { EmptyState } from "@/components/ui/empty-state";
import { anchorTo, elementBox, type Anchor } from "@/libs/anchor";
import { embeddedData } from "@/libs/report-source";
import { useCanvasView } from "../hooks/use-canvas-view";
import {
  buildCanvas,
  cssSize,
  type CanvasItem,
  type CanvasLayout,
  type Rect,
  type ScenarioSource,
  type Size,
  type StateSource,
} from "../libs/layout";
import { countText, hitsText, localeOrder, withPageId, withPersona } from "../libs/filters";
import { findSaved, readMemory, savedItem, writeMemory } from "../libs/memory";
import { MAX_Z, nearestItem, onScreen, overlaps, searchItems, visibleRect } from "../libs/view";
import styles from "../canvas.module.css";
import { CanvasToolbar } from "./canvas-toolbar";
import { CanvasWorld } from "./canvas-world";
import { Minimap } from "./minimap";
import { SelectionPanel } from "./selection-panel";
import { ZoomBar } from "./zoom-bar";

type Props = { summary: Summary; states: StateSource[]; scenarios: ScenarioSource[] };

const NO_ITEMS: CanvasItem[] = [];

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** `sessionStorage`, ou null : refusé, ou rapport en file:// (une seule version, rien à garder). */
function tabStorage(): Storage | null {
  try {
    return embeddedData() ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export const CanvasContent: FC<Props> = ({ summary, states, scenarios }) => {
  const density = summary.options?.scale || 1;
  // Tailles lues sur les images chargées (états, scénarios sans taille dans le JSON).
  const [measured, setMeasured] = useState<Record<string, Size>>({});
  const pending = useRef<Record<string, Size>>({});
  const flush = useRef(0);
  const onMeasure = useCallback(
    (key: string, width: number, height: number) => {
      const size = cssSize({ width, height }, density);
      if (!size) return;
      pending.current[key] = size;
      // Une seule relance de la disposition par image d'écran, même si cent images arrivent.
      if (!flush.current)
        flush.current = requestAnimationFrame(() => {
          flush.current = 0;
          const batch = pending.current;
          pending.current = {};
          setMeasured((m) => ({ ...m, ...batch }));
        });
    },
    [density],
  );
  useEffect(() => () => cancelAnimationFrame(flush.current), []);

  const { ids: stale } = useStale();
  const [outdated, setOutdated] = useState(false);
  /** Filtre « Outdated » : seulement ces pages, null pour tout. */
  const only = outdated ? stale : null;
  const layout = useMemo(() => {
    const results = withPageId(summary.results, (r) => r.routeKey, only);
    const kept = new Set(results.map((r) => r.routeKey));
    return buildCanvas(
      {
        results: withPersona(results),
        states: withPersona(
          withPageId(
            states as Array<StateSource & { persona?: string }>,
            (s) => s.page?.routeKey,
            only,
          ),
        ),
        scenarios: withPersona(
          withPageId(
            scenarios as Array<ScenarioSource & { persona?: string }>,
            (s) => s.routeKey,
            only,
          ),
        ),
        locales: localeOrder(summary.options?.locales, summary.options?.personas),
        order: only ? summary.order?.filter((key) => kept.has(key)) : summary.order,
      },
      (key) => measured[key] ?? null,
    );
  }, [summary, states, scenarios, measured, only]);
  const items = layout?.items ?? NO_ITEMS;
  const byId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  // Capture gardée d'une version à l'autre. Tout l'état suit les ids : pendant une capture en
  // direct, la disposition est relancée chaque seconde et les index changent.
  const [selectedId, setSelectedId] = useState<string | null>(
    () => findSaved(items, readMemory(tabStorage()))?.id ?? null,
  );
  const selected = selectedId === null ? undefined : byId.get(selectedId);
  // Capture retrouvée, à garder cadrée tant que la vue n'a pas bougé (images encore mesurées).
  const framed = useRef(selectedId);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; anchor: Anchor } | null>(
    null,
  );
  const closeMenu = useCallback(() => setMenu(null), []);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [query, setQuery] = useState("");
  /** Recherche lancée, et capture trouvée où elle en est. */
  const [search, setSearch] = useState<{ q: string; id: string | null }>({ q: "", id: null });
  const hits = useMemo(() => searchItems(items, search.q).map((i) => items[i]!), [items, search.q]);
  const hitIds = useMemo(() => new Set(hits.map((it) => it.id)), [hits]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<CanvasItem[]>(items);
  const focusItem = useCallback(
    (item: CanvasItem) => setFocus((f) => ({ id: item.id, n: (f?.n ?? 0) + 1 })),
    [],
  );
  const select = useCallback((item: CanvasItem | undefined) => {
    setSelectedId(item?.id ?? null);
    writeMemory(tabStorage(), item ? savedItem(item) : null);
  }, []);
  const onTap = useCallback(
    (i: number, double: boolean) => {
      // Clic gauche : sélection (double clic : cadrer). Le menu s'ouvre au clic droit.
      // Double clic sur une rangée « Also here » : aller à l'original.
      const hit = items[i];
      const to = double && hit?.origin !== undefined ? items[hit.origin] : hit;
      select(to);
      setMenu(null);
      if (double && to) focusItem(to);
    },
    [focusItem, items, select],
  );
  const view = useCanvasView({ viewportRef, worldRef, panelRef, itemsRef, onTap });
  const { area, fit, hitTest, shift, touched, zoomBy, zoomTo100 } = view;
  const viewRef = view.view;

  // Disposition relancée (capture en direct, image mesurée). Vue pas encore bougée : tout voir, ou
  // la capture retrouvée. Vue bougée : ce que l'utilisateur regarde ne bouge pas à l'écran.
  const shown = useRef<CanvasLayout | null>(null);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = layout;
    itemsRef.current = items;
    if (!layout) return;
    if (before && touched.current) {
      const rect = visibleRect(viewRef.current, area());
      const chosen = before.items.find((it) => it.id === selectedId);
      const mark = chosen && overlaps(chosen, rect) ? chosen : nearestItem(before.items, rect);
      const now = mark && byId.get(mark.id);
      if (!mark || !now || (now.x === mark.x && now.y === mark.y)) return;
      const { z } = viewRef.current;
      shift((mark.x - now.x) * z, (mark.y - now.y) * z);
      return;
    }
    const kept = framed.current === null ? undefined : byId.get(framed.current);
    if (kept) fit({ x: kept.x, y: kept.y, w: kept.w, h: kept.h }, 64, 4, false);
    // Même taille (page rafraîchie) : le panneau ouvert ne doit pas faire sauter la vue.
    else if (!before || !sameRect(before.bounds, layout.bounds))
      fit(layout.bounds, 48, MAX_Z, false);
    // Seule la disposition compte : une sélection ne recadre pas la vue.
  }, [layout]);

  // Cadrer après le rendu : le panneau de sélection doit être affiché pour calculer la zone libre.
  useEffect(() => {
    const item = focus && byId.get(focus.id);
    if (!item) return;
    touched.current = true;
    fit({ x: item.x, y: item.y, w: item.w, h: item.h }, 64, 4);
    // Seule la demande compte : la disposition relancée ne doit pas recadrer la sélection.
  }, [focus]);

  const onOutdated = useCallback(
    (on: boolean) => {
      // Autre contenu : la vue se recadre sur lui, comme à l'ouverture.
      touched.current = false;
      framed.current = null;
      setOutdated(on);
    },
    [touched],
  );

  const fitAll = useCallback(() => {
    if (!layout) return;
    touched.current = true;
    fit(layout.bounds, 48);
  }, [layout, fit, touched]);

  const runSearch = useCallback(
    (dir: number) => {
      const q = query.trim();
      if (!q) return setSearch({ q: "", id: null });
      let next: CanvasItem | undefined;
      if (q === search.q && hits.length) {
        const at = hits.findIndex((it) => it.id === search.id);
        next = hits[(Math.max(at, 0) + dir + hits.length) % hits.length];
      } else next = items[searchItems(items, q)[0] ?? -1];
      setSearch({ q, id: next?.id ?? null });
      if (next) {
        select(next);
        focusItem(next);
      }
    },
    [items, hits, query, search, focusItem, select],
  );
  // Recherche à la frappe, après une pause.
  const runRef = useRef(runSearch);
  useEffect(() => {
    runRef.current = runSearch;
  }, [runSearch]);
  useEffect(() => {
    const t = window.setTimeout(() => runRef.current(0), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") select(undefined);
      else if (e.shiftKey && e.code === "Digit1") fitAll();
      else if (e.shiftKey && e.code === "Digit0") zoomTo100();
      else if (e.shiftKey && e.code === "Digit2" && selected) focusItem(selected);
      else if (!mod && (e.key === "+" || e.key === "=")) zoomBy(1.25);
      else if (!mod && (e.key === "-" || e.key === "_")) zoomBy(0.8);
      else if (mod && e.key === "0") zoomTo100();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fitAll, zoomTo100, zoomBy, focusItem, select, selected]);

  // Clic droit sur une capture : sélection et menu au curseur, à la place du menu du navigateur.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onContextMenu = (e: MouseEvent) => {
      const it = itemsRef.current[hitTest(e.clientX, e.clientY)];
      if (!it) {
        setMenu(null);
        return;
      }
      e.preventDefault();
      // Menu seul : la sélection (panneau en haut à droite) reste au clic gauche.
      const at = { x: e.clientX, y: e.clientY };
      // Retrouvée par son id : pendant une capture en direct, la disposition change.
      const image = () => {
        const now = itemsRef.current.find((item) => item.id === it.id);
        const r = vp.getBoundingClientRect();
        return now ? onScreen(now, viewRef.current, r.left, r.top) : null;
      };
      setMenu({ id: it.id, ...at, anchor: anchorTo(at, image, () => elementBox(vp)) });
    };
    vp.addEventListener("contextmenu", onContextMenu);
    return () => vp.removeEventListener("contextmenu", onContextMenu);
  }, [hitTest, viewRef]);

  const images = useMemo(() => items.filter((i) => i.file).length, [items]);
  // « Also here » montre l'image d'une autre page : comptée une fois.
  const staleImages = useMemo(
    () =>
      items.filter((i) => i.file && i.origin === undefined && i.pageId && stale.has(i.pageId))
        .length,
    [items, stale],
  );
  const menuItem = menu ? byId.get(menu.id) : undefined;
  const origin = selected?.origin === undefined ? undefined : items[selected.origin];
  const menuAt =
    menu && menuItem
      ? {
          x: menu.x,
          y: menu.y,
          anchor: menu.anchor,
          context: menuItem.context,
          title: menuItem.title,
          pageId: menuItem.pageId,
        }
      : null;

  return (
    <>
      <CanvasToolbar
        count={countText(images)}
        stale={staleImages}
        outdated={outdated}
        onOutdated={onOutdated}
        query={query}
        onQuery={setQuery}
        hitsText={hitsText({
          q: search.q,
          hits: hits.length,
          hit: hits.findIndex((it) => it.id === selectedId),
        })}
        onStep={runSearch}
      />
      <div className="relative min-h-0 flex-1" data-canvas-stage>
        <div ref={viewportRef} className={`absolute inset-0 overflow-hidden ${styles.viewport}`}>
          <div ref={worldRef} className={styles.world}>
            {layout && view.cull && (
              <CanvasWorld
                layout={layout}
                cull={view.cull}
                selectedId={selectedId}
                hits={hitIds}
                onMeasure={onMeasure}
              />
            )}
          </div>
        </div>
        {!layout && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <EmptyState
              icon={outdated ? <CircleCheck /> : <ImageOff />}
              title={outdated ? "No outdated image" : "No capture in this report"}
              className="max-w-md"
            />
          </div>
        )}
        {layout && (
          <>
            <ZoomBar
              zoom={view.zoom}
              onZoomIn={() => zoomBy(1.25)}
              onZoomOut={() => zoomBy(0.8)}
              onReset={zoomTo100}
              onFit={fitAll}
            />
            <Minimap layout={layout} selected={selected} view={view} />
          </>
        )}
        {selected && (
          <SelectionPanel
            ref={panelRef}
            item={selected}
            density={density}
            onClose={() => select(undefined)}
            onFit={() => focusItem(selected)}
            onOrigin={
              origin &&
              (() => {
                select(origin);
                focusItem(origin);
              })
            }
          />
        )}
        <CaptureMenu at={menuAt} onClose={closeMenu} />
      </div>
    </>
  );
};
