"use client";

import {
  Clapperboard,
  Frame,
  LayoutGrid,
  MousePointerClick,
  Play,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type FC } from "react";

import { fetchLauncherInfo } from "@/features/launcher/libs/api";
import { LAUNCHER_PAGES_HREF, LAUNCHER_RUN_HREF } from "@/features/launcher/libs/routes";
import { embeddedData, isLive, LIVE_EVENT, viewHref, type ReportView } from "@/libs/report-source";

/** Vue de la nav : les vues du rapport, plus le lanceur (`run`, mode ui seulement). */
type NavView = ReportView | "run";

const TABS: Array<{ view: ReportView; label: string; file: string; icon: LucideIcon }> = [
  { view: "index", label: "Pages", file: "summary.json", icon: LayoutGrid },
  { view: "states", label: "States", file: "states.json", icon: MousePointerClick },
  { view: "scenarios", label: "Scenarios", file: "scenarios.json", icon: Clapperboard },
  { view: "canvas", label: "Canvas", file: "summary.json", icon: Frame },
];

/** Vue en cours, lue dans l'URL : `states.html` (rapport) ou `/states/` (dev). */
function currentView(pathname: string, ui: boolean): NavView {
  const match = /\/(states|scenarios|canvas|run)(\.html|\/)?$/.exec(pathname);
  if (match) return match[1] as NavView;
  // Mode ui : le lanceur est sur `/`, la page Pages sur LAUNCHER_PAGES_HREF.
  if (ui && pathname === LAUNCHER_RUN_HREF) return "run";
  return "index";
}

/** Liens des vues. Mode ui : chemins absolus du serveur, Pages déplacée hors de `/`. */
function viewHrefs(ui: boolean): Record<ReportView, string> {
  if (ui)
    return {
      index: LAUNCHER_PAGES_HREF,
      states: "/states/",
      scenarios: "/scenarios/",
      canvas: "/canvas/",
    };
  return {
    index: viewHref("index"),
    states: viewHref("states"),
    scenarios: viewHref("scenarios"),
    canvas: viewHref("canvas"),
  };
}

const tabClass = (active: boolean) =>
  // Même rendu que HeaderNavLink de RenderFlow (src/components/ui/navigation/header-nav-link.tsx).
  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-all ${
    active
      ? "bg-white/4 text-white shadow-btn-neutral"
      : "text-white/70 hover:bg-white/5 hover:text-white"
  }`;

/**
 * Onglets des vues. Liens simples (pas next/link) : en file://, le routeur de Next ne peut pas
 * charger les pages. Un onglet sans son JSON (option non lancée) est masqué. L'onglet Run
 * n'apparaît que si le serveur `render-atlas ui` répond (`GET /api/launcher`).
 */
export const AtlasNav: FC = () => {
  const [available, setAvailable] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<NavView>("index");
  const [hrefs, setHrefs] = useState<Record<ReportView, string> | null>(null);
  const [ui, setUi] = useState(false);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const update = () => setLive(isLive());
    update();
    window.addEventListener(LIVE_EVENT, update);
    return () => window.removeEventListener(LIVE_EVENT, update);
  }, []);
  useEffect(() => {
    setView(currentView(window.location.pathname, false));
    setHrefs(viewHrefs(false));
    let cancelled = false;
    // Hors mode ui (file://, view, capture live), la réponse est null : rien ne change.
    void fetchLauncherInfo().then((info) => {
      if (cancelled || !info) return;
      setUi(true);
      setView(currentView(window.location.pathname, true));
      setHrefs(viewHrefs(true));
    });
    const embedded = embeddedData();
    for (const file of new Set(TABS.map((t) => t.file))) {
      if (embedded) {
        setAvailable((prev) => ({ ...prev, [file]: Boolean(embedded[file]) }));
        continue;
      }
      fetch(`/atlas/${file}`, { method: "HEAD", cache: "no-store" })
        .then((res) => setAvailable((prev) => ({ ...prev, [file]: res.ok })))
        .catch(() => setAvailable((prev) => ({ ...prev, [file]: false })));
    }
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <nav className="sticky top-0 z-20 border-b border-white/10 bg-neutral-950/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-1 px-6 text-sm">
        <span className="mr-4 font-medium text-neutral-200">Render Atlas</span>
        {ui && (
          <a href={LAUNCHER_RUN_HREF} className={tabClass(view === "run")}>
            <Play className="h-4 w-4" />
            <span>Run</span>
          </a>
        )}
        {hrefs &&
          TABS.filter((t) => available[t.file]).map((tab) => (
            <a key={tab.view} href={hrefs[tab.view]} className={tabClass(view === tab.view)}>
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </a>
          ))}
        {live && (
          <span className="ml-auto flex items-center gap-2 text-xs text-white/70">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            Live capture
          </span>
        )}
      </div>
    </nav>
  );
};
