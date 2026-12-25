"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FC } from "react";
import { ImageOff } from "lucide-react";
import type { Summary } from "@core/report/types";
import { CaptureMenu } from "@/components/capture-menu/capture-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { embeddedData } from "@/libs/report-source";
import { useCanvasView } from "../hooks/use-canvas-view";
import {
  buildCanvasData,
  cssSize,
  type ScenarioSource,
  type Size,
  type StateSource,
} from "../libs/layout";
import {
  countText,
  hitsText,
  nextPick,
  NO_SEARCH,
  withPersona,
  type CanvasPick,
  type CanvasSearch,
} from "../libs/filters";
import {
  findSaved,
  layoutFor,
  readMemory,
  savedItem,
  writeMemory,
  type CanvasMemory,
} from "../libs/memory";
import { MAX_Z, searchItems } from "../libs/view";
import styles from "../canvas.module.css";
import { CanvasToolbar } from "./canvas-toolbar";
import { CanvasWorld } from "./canvas-world";
import { Minimap } from "./minimap";
import { SelectionPanel } from "./selection-panel";
import { ZoomBar } from "./zoom-bar";

type Props = { summary: Summary; states: StateSource[]; scenarios: ScenarioSource[] };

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
    (file: string, width: number, height: number) => {
      const size = cssSize({ width, height }, density);
      if (!size) return;
      pending.current[file] = size;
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

  const layouts = useMemo(
    () =>
      buildCanvasData(
        {
          results: withPersona(summary.results),
          states: withPersona(states as Array<StateSource & { persona?: string }>),
          scenarios: withPersona(scenarios as Array<ScenarioSource & { persona?: string }>),
          locales: summary.options?.locales ?? [],
          order: summary.order,
        },
        (file) => measured[file] ?? null,
      ),
    [summary, states, scenarios, measured],
  );
  const filters = useMemo(
    () => ({
      locale: [...new Set(layouts.map((l) => l.locale))],
      viewport: [...new Set(layouts.map((l) => l.viewport))],
    }),
    [layouts],
  );
  // Vue gardée d'une version à l'autre. Écrite sur une action de l'utilisateur seulement : un repli
  // (écran absent de cette version) n'efface pas son choix.
  const [initial] = useState<CanvasMemory>(() => readMemory(tabStorage()));
  const memory = useRef(initial);
  const remember = useCallback((next: CanvasMemory) => {
    memory.current = next;
    writeMemory(tabStorage(), next);
  }, []);
  const [pick, setPick] = useState<CanvasPick | null>(initial.pick);
  const layout = layoutFor(layouts, pick);
  const pickKey = layout ? `${layout.locale}|${layout.viewport}` : "";

  const [selected, setSelected] = useState(() => findSaved(layout?.items ?? [], initial.item));
  // Capture retrouvée, à garder cadrée tant que la vue n'a pas bougé (images encore mesurées).
  const framed = useRef(selected);
  const [menu, setMenu] = useState<{ i: number; x: number; y: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [focus, setFocus] = useState<{ i: number; n: number } | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<CanvasSearch>(NO_SEARCH);

  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusItem = useCallback((i: number) => setFocus((f) => ({ i, n: (f?.n ?? 0) + 1 })), []);
  const { locale: shownLocale, viewport: shownViewport } = layout ?? {};
  const select = useCallback(
    (i: number) => {
      setSelected(i);
      const picked = layout?.items[i];
      if (shownLocale === undefined || shownViewport === undefined) return;
      remember({
        pick: { locale: shownLocale, viewport: shownViewport },
        item: picked ? savedItem(picked) : null,
      });
    },
    [layout, remember, shownLocale, shownViewport],
  );
  // Sans choix fait, c'est l'écran affiché que l'on veut retrouver : noté en quittant la page
  // seulement, car pendant une capture la première disposition n'est pas encore la bonne.
  useEffect(() => {
    const onLeave = () => {
      if (memory.current.pick || shownLocale === undefined || shownViewport === undefined) return;
      remember({ pick: { locale: shownLocale, viewport: shownViewport }, item: null });
    };
    window.addEventListener("pagehide", onLeave);
    return () => window.removeEventListener("pagehide", onLeave);
  }, [remember, shownLocale, shownViewport]);
  const onTap = useCallback(
    (i: number, double: boolean, _point: { x: number; y: number }) => {
      // Clic gauche : sélection (double clic : cadrer). Le menu s'ouvre au clic droit.
      // Double clic sur une rangée « Also here » : aller à l'original.
      const to = double ? (layout?.items[i]?.origin ?? i) : i;
      select(to);
      setMenu(null);
      if (double) focusItem(to);
    },
    [focusItem, layout, select],
  );
  const view = useCanvasView({ viewportRef, worldRef, panelRef, onTap });
  const { fit, touched, zoomBy, zoomTo100 } = view;

  // Nouvelle langue ou nouvel écran : tout voir. Disposition relancée (image mesurée) : recadrer
  // seulement si l'utilisateur n'a pas encore bougé la vue.
  const lastPick = useRef("");
  useEffect(() => {
    if (!layout) return;
    if (!lastPick.current) {
      // Premier affichage : la capture retrouvée reste sélectionnée.
      lastPick.current = pickKey;
    } else if (lastPick.current !== pickKey) {
      lastPick.current = pickKey;
      touched.current = false;
      framed.current = -1;
      setSelected(-1);
      setMenu(null);
      setSearch(NO_SEARCH);
    } else if (touched.current) return;
    const kept = layout.items[framed.current];
    if (kept) fit({ x: kept.x, y: kept.y, w: kept.w, h: kept.h }, 64, 4, false);
    else fit(layout.bounds, 48, MAX_Z, false);
  }, [layout, pickKey, fit, touched]);

  // Cadrer après le rendu : le panneau de sélection doit être affiché pour calculer la zone libre.
  useEffect(() => {
    const item = focus && layout?.items[focus.i];
    if (!item) return;
    touched.current = true;
    fit({ x: item.x, y: item.y, w: item.w, h: item.h }, 64, 4);
    // Seule la demande compte : la disposition relancée ne doit pas recadrer la sélection.
  }, [focus]);

  const fitAll = useCallback(() => {
    if (!layout) return;
    touched.current = true;
    fit(layout.bounds, 48);
  }, [layout, fit, touched]);

  const runSearch = useCallback(
    (dir: number) => {
      if (!layout) return;
      const t = query.trim().toLowerCase();
      if (!t) return setSearch(NO_SEARCH);
      let next: CanvasSearch;
      if (t !== search.q || !search.hits.length)
        next = { q: t, hits: searchItems(layout.items, t), hit: 0 };
      else next = { ...search, hit: (search.hit + dir + search.hits.length) % search.hits.length };
      setSearch(next);
      const i = next.hits[next.hit];
      if (i !== undefined) {
        select(i);
        focusItem(i);
      }
    },
    [layout, query, search, focusItem, select],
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
      if (e.key === "Escape") select(-1);
      else if (e.shiftKey && e.code === "Digit1") fitAll();
      else if (e.shiftKey && e.code === "Digit0") zoomTo100();
      else if (e.shiftKey && e.code === "Digit2" && selected >= 0) focusItem(selected);
      else if (!mod && (e.key === "+" || e.key === "=")) zoomBy(1.25);
      else if (!mod && (e.key === "-" || e.key === "_")) zoomBy(0.8);
      else if (mod && e.key === "0") zoomTo100();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fitAll, zoomTo100, zoomBy, focusItem, select, selected]);

  const onPick = useCallback(
    (key: keyof CanvasPick, value: string) => {
      const next = nextPick(layouts, layout ?? { locale: "", viewport: "" }, key, value);
      setPick(next);
      remember({ pick: next, item: null });
    },
    [layout, layouts, remember],
  );

  // Clic droit sur une capture : sélection et menu au curseur, à la place du menu du navigateur.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onContextMenu = (e: MouseEvent) => {
      const it = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
      if (!it) {
        setMenu(null);
        return;
      }
      e.preventDefault();
      // Menu seul : la sélection (panneau en haut à droite) reste au clic gauche.
      setMenu({ i: Number(it.dataset.i), x: e.clientX, y: e.clientY });
    };
    vp.addEventListener("contextmenu", onContextMenu);
    return () => vp.removeEventListener("contextmenu", onContextMenu);
  }, []);

  // Molette ou pincement : l'image bouge sous le menu, il se ferme.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!menu || !vp) return;
    vp.addEventListener("wheel", closeMenu, { passive: true });
    return () => vp.removeEventListener("wheel", closeMenu);
  }, [menu, closeMenu]);

  const hits = useMemo(() => new Set(search.hits), [search.hits]);
  const item = layout && selected >= 0 ? layout.items[selected] : undefined;
  const images = layout ? layout.items.filter((i) => i.file).length : 0;
  const pages = layout ? layout.sections.length : 0;

  const menuItem = menu && layout ? layout.items[menu.i] : undefined;
  const menuAt =
    menu && menuItem
      ? { x: menu.x, y: menu.y, context: menuItem.context, title: menuItem.title }
      : null;

  return (
    <>
      <CanvasToolbar
        startedAt={summary.startedAt}
        count={countText(images, pages)}
        filters={filters}
        layouts={layouts}
        locale={layout?.locale ?? ""}
        viewport={layout?.viewport ?? ""}
        onPick={onPick}
        query={query}
        onQuery={setQuery}
        hitsText={hitsText(search)}
        onStep={runSearch}
      />
      <div className="relative min-h-0 flex-1" data-canvas-stage>
        <div ref={viewportRef} className={`absolute inset-0 overflow-hidden ${styles.viewport}`}>
          <div ref={worldRef} className={styles.world}>
            {layout && (
              <CanvasWorld layout={layout} selected={selected} hits={hits} onMeasure={onMeasure} />
            )}
          </div>
        </div>
        {!layout && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <EmptyState
              icon={<ImageOff />}
              title="No capture in this report"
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
        {item && (
          <SelectionPanel
            ref={panelRef}
            item={item}
            density={density}
            onClose={() => select(-1)}
            onFit={() => focusItem(selected)}
            onOrigin={
              item.origin === undefined
                ? undefined
                : () => {
                    const to = item.origin!;
                    select(to);
                    focusItem(to);
                  }
            }
          />
        )}
        <CaptureMenu at={menuAt} onClose={closeMenu} />
      </div>
    </>
  );
};
