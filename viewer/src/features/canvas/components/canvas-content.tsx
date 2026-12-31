"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { CircleCheck, ImageOff } from "lucide-react";
import { countImages } from "@core/report/images";
import type { Summary } from "@core/report/types";
import { CaptureMenu } from "@/components/capture-menu/capture-menu";
import { useStale } from "@/components/stale/stale-context";
import { EmptyState } from "@/components/ui/empty-state";
import { anchorTo, elementBox, type Anchor } from "@/libs/anchor";
import { countText } from "@/libs/format";
import { displayedReport, embeddedData } from "@/libs/report-source";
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
import { hitsText, localeOrder, withPageId, withPersona } from "../libs/filters";
import {
  findSaved,
  readMemory,
  readView,
  savedItem,
  viewBack,
  writeMemory,
  writeView,
} from "../libs/memory";
import { addIds, boundsOf, idsIn, pagesOf, toggleId } from "../libs/selection";
import {
  MAX_Z,
  nearestItem,
  onScreen,
  overlaps,
  searchItems,
  sectionAt,
  visibleRect,
  worldPoint,
} from "../libs/view";
import styles from "../canvas.module.css";
import { CanvasToolbar } from "./canvas-toolbar";
import { CanvasWorld } from "./canvas-world";
import { GroupPanel } from "./group-panel";
import { Minimap } from "./minimap";
import { SelectionPanel } from "./selection-panel";
import { UndoControls } from "./undo-controls";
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

  const { report: staleReport, ids: stale, refreshing } = useStale();
  /** Vue d'avant le rechargement de la page, à remettre une fois. */
  const [savedView] = useState(() => readView(tabStorage(), displayedReport()));
  const viewToRestore = useRef(savedView);
  const [outdated, setOutdated] = useState(savedView?.outdated ?? false);
  /** Filtre « Outdated » : seulement ces pages, null pour tout. */
  const only = outdated ? stale : null;
  const sources = useMemo(() => {
    const results = withPageId(summary.results, (r) => r.routeKey, only);
    const kept = new Set(results.map((r) => r.routeKey));
    return {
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
    };
  }, [summary, states, scenarios, only]);
  const layout = useMemo(
    () => buildCanvas(sources, (key) => measured[key] ?? null),
    [sources, measured],
  );
  const items = layout?.items ?? NO_ITEMS;
  const byId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  // Capture gardée d'une version à l'autre. Tout l'état suit les ids : pendant une capture en
  // direct, la disposition est relancée chaque seconde et les index changent.
  const [chosenIds, setChosenIds] = useState<string[]>(() => {
    const saved = findSaved(items, readMemory(tabStorage()));
    return saved ? [saved.id] : [];
  });
  // Captures choisies et affichées : le filtre « Outdated » peut en cacher.
  const chosen = useMemo(() => chosenIds.flatMap((id) => byId.get(id) ?? []), [chosenIds, byId]);
  const chosenSet = useMemo(() => new Set(chosen.map((it) => it.id)), [chosen]);
  /** Dernière capture choisie : repère de la vue et de la recherche. */
  const selected = chosen.at(-1);
  const selectedId = selected?.id ?? null;
  // Capture retrouvée, à garder cadrée tant que la vue n'a pas bougé (images encore mesurées).
  const framed = useRef(selectedId);
  /** Menu d'une capture (`id`), ou d'une section (sa route). */
  const [menu, setMenu] = useState<{
    id: string;
    section: boolean;
    x: number;
    y: number;
    anchor: Anchor;
  } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [focus, setFocus] = useState<{ ids: string[]; n: number } | null>(null);
  const [query, setQuery] = useState("");
  /** Recherche lancée, et capture trouvée où elle en est. */
  const [search, setSearch] = useState<{ q: string; id: string | null }>({ q: "", id: null });
  const hits = useMemo(() => searchItems(items, search.q).map((i) => items[i]!), [items, search.q]);
  const hitIds = useMemo(() => new Set(hits.map((it) => it.id)), [hits]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<CanvasItem[]>(items);
  const frameRef = useRef<HTMLDivElement>(null);
  const focusItems = useCallback(
    (list: CanvasItem[]) => setFocus((f) => ({ ids: list.map((it) => it.id), n: (f?.n ?? 0) + 1 })),
    [],
  );
  const choose = useCallback(
    (ids: string[]) => {
      setChosenIds(ids);
      const last = byId.get(ids.at(-1) ?? "");
      writeMemory(tabStorage(), last ? savedItem(last) : null);
    },
    [byId],
  );
  const select = useCallback(
    (item: CanvasItem | undefined) => choose(item ? [item.id] : []),
    [choose],
  );
  // Groupe fait à partir de ce qui se voit : une capture cachée par le filtre n'y revient pas.
  const toggle = useCallback(
    (id: string) => choose(toggleId([...chosenSet], id)),
    [choose, chosenSet],
  );
  const onFrameSelect = useCallback(
    (frame: Rect) => {
      setMenu(null);
      choose(addIds([...chosenSet], idsIn(items, frame)));
    },
    [choose, chosenSet, items],
  );
  const onTap = useCallback(
    (i: number, { double, add }: { double: boolean; add: boolean }) => {
      if (add) {
        // Maj + clic à côté d'une capture : le groupe reste.
        const it = items[i];
        if (it) toggle(it.id);
        setMenu(null);
        return;
      }
      // Clic gauche : sélection (double clic : cadrer). Le menu s'ouvre au clic droit.
      // Double clic sur une rangée « Also here » : aller à l'original.
      const hit = items[i];
      const to = double && hit?.origin !== undefined ? items[hit.origin] : hit;
      // Second clic simple sur la seule capture choisie : elle n'est plus choisie.
      const again = !double && to !== undefined && chosenSet.size === 1 && chosenSet.has(to.id);
      select(again ? undefined : to);
      setMenu(null);
      if (double && to) focusItems([to]);
    },
    [chosenSet, focusItems, items, select, toggle],
  );
  const view = useCanvasView({
    viewportRef,
    worldRef,
    panelRef,
    itemsRef,
    frameRef,
    onTap,
    onFrameSelect,
  });
  const { area, fit, go, hitTest, shift, touched, zoomBy, zoomTo100 } = view;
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
      // Repère encore là : avec le filtre « Outdated », une page rafraîchie s'en va.
      const kept = before.items.filter((it) => byId.has(it.id));
      const chosen = kept.find((it) => it.id === selectedId);
      const mark = chosen && overlaps(chosen, rect) ? chosen : nearestItem(kept, rect);
      const now = mark && byId.get(mark.id);
      if (!mark || !now || (now.x === mark.x && now.y === mark.y)) return;
      const { z } = viewRef.current;
      shift((mark.x - now.x) * z, (mark.y - now.y) * z);
      return;
    }
    const back = viewToRestore.current;
    if (back) {
      viewToRestore.current = null;
      framed.current = null;
      touched.current = back.touched;
      go(viewBack(items, back), false);
      return;
    }
    const kept = framed.current === null ? undefined : byId.get(framed.current);
    if (kept) fit({ x: kept.x, y: kept.y, w: kept.w, h: kept.h }, 64, 4, false);
    // Même taille (page rafraîchie) : le panneau ouvert ne doit pas faire sauter la vue.
    else if (!before || !sameRect(before.bounds, layout.bounds))
      fit(layout.bounds, 48, MAX_Z, false);
    // Seule la disposition compte : une sélection ne recadre pas la vue.
  }, [layout]);

  // Départ de la page (rechargement, autre onglet de la galerie) : la vue est gardée.
  useEffect(() => {
    const save = () => {
      // Rien d'affiché encore : la vue gardée reste celle d'avant.
      if (!shown.current) return;
      const view = viewRef.current;
      const mark = nearestItem(shown.current.items, visibleRect(view, area()));
      writeView(tabStorage(), {
        report: displayedReport(),
        view,
        touched: touched.current,
        outdated,
        mark: mark ? { id: mark.id, x: mark.x, y: mark.y } : null,
      });
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [area, outdated, touched, viewRef]);

  // Pages en cours de capture : leur nouvelle taille ne doit pas recadrer la vue.
  useEffect(() => {
    if (refreshing.size) touched.current = true;
  }, [refreshing, touched]);

  const keepView = useCallback(() => void (touched.current = true), [touched]);

  // Cadrer après le rendu : le panneau de sélection doit être affiché pour calculer la zone libre.
  useEffect(() => {
    const rect = focus && boundsOf(focus.ids.flatMap((id) => byId.get(id) ?? []));
    if (!rect) return;
    touched.current = true;
    fit(rect, 64, 4);
    // Seule la demande compte : la disposition relancée ne doit pas recadrer la sélection.
  }, [focus]);

  const onOutdated = useCallback(
    (on: boolean) => {
      // Autre contenu : la vue se recadre sur lui, comme à l'ouverture.
      touched.current = false;
      framed.current = null;
      viewToRestore.current = null;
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
        focusItems([next]);
      }
    },
    [items, hits, query, search, focusItems, select],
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
      // Une case à cocher n'est pas un champ de texte : Échap et les raccourcis y marchent.
      const field = "input:not([type=checkbox]), textarea, select";
      if ((e.target as HTMLElement | null)?.closest?.(field)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") select(undefined);
      else if (e.shiftKey && e.code === "Digit1") fitAll();
      else if (e.shiftKey && e.code === "Digit0") zoomTo100();
      else if (e.shiftKey && e.code === "Digit2" && chosen.length) focusItems(chosen);
      else if (!mod && (e.key === "+" || e.key === "=")) zoomBy(1.25);
      else if (!mod && (e.key === "-" || e.key === "_")) zoomBy(0.8);
      else if (mod && e.key === "0") zoomTo100();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fitAll, zoomTo100, zoomBy, focusItems, select, chosen]);

  // Clic droit sur une capture, ou sur le fond ou le titre d'une section : menu au curseur, à la
  // place du menu du navigateur.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onContextMenu = (e: MouseEvent) => {
      const it = itemsRef.current[hitTest(e.clientX, e.clientY)];
      const box = vp.getBoundingClientRect();
      const point = worldPoint(viewRef.current, e.clientX - box.left, e.clientY - box.top);
      const section = it
        ? undefined
        : sectionAt(shown.current?.sections ?? [], point.x, point.y, viewRef.current.z);
      if (!it && !section) {
        setMenu(null);
        return;
      }
      e.preventDefault();
      // Menu seul : la sélection (panneau en haut à droite) reste au clic gauche.
      const at = { x: e.clientX, y: e.clientY };
      // Retrouvée par son id : pendant une capture en direct, la disposition change.
      const image = () => {
        const now = it
          ? itemsRef.current.find((item) => item.id === it.id)
          : shown.current?.sections.find((s) => s.routeKey === section?.routeKey);
        const r = vp.getBoundingClientRect();
        return now ? onScreen(now, viewRef.current, r.left, r.top) : null;
      };
      setMenu({
        id: it?.id ?? section?.routeKey ?? "",
        section: !it,
        ...at,
        anchor: anchorTo(at, image, () => elementBox(vp)),
      });
    };
    vp.addEventListener("contextmenu", onContextMenu);
    return () => vp.removeEventListener("contextmenu", onContextMenu);
  }, [hitTest, viewRef]);

  // Même calcul que la liste des versions : les deux nombres sont égaux sans filtre.
  const images = useMemo(() => countImages(sources), [sources]);
  // « Also here » montre l'image d'une autre page : comptée une fois.
  const staleImages = useMemo(
    () =>
      items.filter((i) => i.file && i.origin === undefined && i.pageId && stale.has(i.pageId))
        .length,
    [items, stale],
  );
  const origin = selected?.origin === undefined ? undefined : items[selected.origin];
  const menuAt = useMemo(() => {
    if (!menu) return null;
    const { id, section, x, y, anchor } = menu;
    if (!section) {
      const it = byId.get(id);
      return it ? { x, y, anchor, context: it.context, title: it.title, pageId: it.pageId } : null;
    }
    const found = layout?.sections.find((s) => s.routeKey === id);
    // « Also here » montre l'image d'une autre page : elle n'est pas à refaire avec la section.
    const own = found?.items.filter((it) => it.origin === undefined) ?? [];
    // Les pages seulement : une section peut avoir des centaines d'états.
    const context = own.filter((it) => it.kind === "page").map((it) => it.context);
    return found ? { x, y, anchor, context, title: found.route, pageId: pagesOf(own) } : null;
  }, [menu, byId, layout]);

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
                chosen={chosenSet}
                hits={hitIds}
                onToggle={toggle}
                onMeasure={onMeasure}
              />
            )}
          </div>
          <div ref={frameRef} className={styles.frame} hidden />
        </div>
        {/* Filtre remis au rechargement : la liste des images obsolètes n'est pas encore lue. */}
        {!layout && !(outdated && !staleReport) && (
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
              view={view}
              onZoomIn={() => zoomBy(1.25)}
              onZoomOut={() => zoomBy(0.8)}
              onReset={zoomTo100}
              onFit={fitAll}
            >
              <UndoControls onMove={keepView} />
            </ZoomBar>
            <Minimap layout={layout} selected={chosen} view={view} />
          </>
        )}
        {chosen.length > 1 && (
          <GroupPanel
            ref={panelRef}
            items={chosen}
            onClose={() => select(undefined)}
            onFit={() => focusItems(chosen)}
          />
        )}
        {selected && chosen.length === 1 && (
          <SelectionPanel
            ref={panelRef}
            item={selected}
            density={density}
            onClose={() => select(undefined)}
            onFit={() => focusItems([selected])}
            onOrigin={
              origin &&
              (() => {
                select(origin);
                focusItems([origin]);
              })
            }
          />
        )}
        <CaptureMenu at={menuAt} onClose={closeMenu} onRemove={keepView} />
      </div>
    </>
  );
};
