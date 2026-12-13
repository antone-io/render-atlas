"use client";

import {
  Aperture,
  Clapperboard,
  Frame,
  LayoutGrid,
  MousePointerClick,
  Play,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type FC } from "react";

import { StatusBadge } from "@/components/ui/status-badge";

import { fetchLauncherInfo } from "@/features/launcher/libs/api";
import { LAUNCHER_PAGES_HREF, LAUNCHER_RUN_HREF } from "@/features/launcher/libs/routes";
import { cn } from "@/libs/cn";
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

/**
 * Lien de vue (« Sidebar navigation » de Coolify, mis à plat dans la barre du haut) : la ligne ne
 * se remplit jamais, l'icône est dans une tuile de 30 px à tranche, violette quand la vue est active.
 */
const NavLink: FC<{ href: string; active: boolean; icon: LucideIcon; label: string }> = ({
  href,
  active,
  icon: Icon,
  label,
}) => (
  <a
    href={href}
    aria-current={active ? "page" : undefined}
    className={cn(
      "group flex h-9 shrink-0 items-center gap-2 rounded-lg pr-2.5 pl-1 text-ui font-medium outline-none",
      "transition-colors duration-[120ms] focus-visible:shadow-focus-ring",
      active ? "text-fg" : "text-fg-dim hover:text-fg",
    )}
  >
    <span
      className={cn(
        "box-content flex size-4 items-center justify-center rounded-lg border p-1.5",
        "transition-[transform,box-shadow,border-color,background-color] duration-[80ms] ease-out",
        active
          ? "border-brand-border bg-linear-to-b from-brand-hover to-brand-press text-white shadow-depth-brand"
          : "border-white/7 bg-white/3 text-neutral-400 shadow-depth group-hover:-translate-y-px group-hover:shadow-depth-hover group-active:translate-y-0.5 group-active:shadow-none",
      )}
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden />
    </span>
    <span className="max-sm:sr-only">{label}</span>
  </a>
);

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
  // Barre sans bord au repos ; trait fin, flou et ombre douce une fois la page défilée (Coolify).
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <header
      className={cn(
        "sticky top-0 z-30 h-(--header-height) shrink-0 border-b transition-[background-color,border-color,box-shadow] duration-150",
        scrolled
          ? "border-chrome-border bg-app/85 shadow-[0_4px_16px_rgb(0_0_0/0.35)] backdrop-blur-md"
          : "border-transparent bg-app",
      )}
    >
      <nav aria-label="Views" className="flex h-full items-center gap-1 px-4 sm:px-6">
        <span className="mr-4 flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight text-fg">
          <span className="flex size-5 items-center justify-center rounded-md bg-linear-to-b from-brand-hover to-brand-press text-white">
            <Aperture className="size-3" strokeWidth={2.25} aria-hidden />
          </span>
          Render Atlas
        </span>
        {ui && <NavLink href={LAUNCHER_RUN_HREF} active={view === "run"} icon={Play} label="Run" />}
        {hrefs &&
          TABS.filter((t) => available[t.file]).map((tab) => (
            <NavLink
              key={tab.view}
              href={hrefs[tab.view]}
              active={view === tab.view}
              icon={tab.icon}
              label={tab.label}
            />
          ))}
        {live && (
          <StatusBadge tone="danger" pulse className="ml-auto shrink-0 text-xs text-fg-dim">
            Live capture
          </StatusBadge>
        )}
      </nav>
    </header>
  );
};
