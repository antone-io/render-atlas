import { pageId } from "@core/report/sources-types";
import type { ScenarioRecord } from "@core/report/scenarios-types";
import { scenarioContext, type CaptureContext } from "@/libs/capture-context";

/** Largeur maximale d'une capture dans une ligne (px CSS). */
export const SHOT_MAX_WIDTH = 410;

export type ShotSize = { width: number; height: number; shownWidth: number; shownHeight: number };
export type Shot = {
  file: string;
  /** Date de l'image : dans son adresse, pour montrer une image refaite. */
  capturedAt?: string;
  name: string;
  size: ShotSize | null;
  /** Page à refaire pour cette image. */
  pageId: string;
  /** Texte de « Copy context » (menu du clic droit). */
  context: CaptureContext;
};
export type Row = Omit<ScenarioRecord, "status"> & {
  id: string;
  status: "ok" | "failed" | "running";
  shots: Shot[];
  /** Cadre commun des captures de la ligne : taille de la plus grande affichée. */
  frame: { width: number; height: number } | null;
};

/** Taille affichée : `max` px de large au plus, proportions gardées. */
export function shotSize(
  width: number | undefined,
  height: number | undefined,
  max = SHOT_MAX_WIDTH,
): ShotSize | null {
  if (!width || !height) return null;
  const shown = Math.min(width, max);
  return {
    width,
    height,
    shownWidth: Math.round(shown),
    shownHeight: Math.round((height * shown) / width),
  };
}

export function toRows(scenarios: ScenarioRecord[]): Row[] {
  return [...scenarios]
    .sort(
      (a, b) =>
        a.routeKey.localeCompare(b.routeKey) ||
        (a.persona ?? "").localeCompare(b.persona ?? "") ||
        a.viewport.localeCompare(b.viewport) ||
        a.locale.localeCompare(b.locale),
    )
    .map((s, i) => {
      const shots = s.steps
        .filter((st) => st.file)
        .map((st) => ({
          file: st.file!,
          capturedAt: st.capturedAt,
          name: st.name ?? st.label,
          size: shotSize(st.width, st.height),
          pageId: pageId(s),
          context: scenarioContext(s, { ...st, file: st.file! }),
        }));
      const sizes = shots.map((sh) => sh.size).filter((size): size is ShotSize => Boolean(size));
      return {
        ...s,
        id: String(i),
        // Statut inconnu (rapport d'une autre version) : montré comme un échec plutôt que caché.
        status: s.running ? "running" : s.status === "ok" ? "ok" : "failed",
        blocked: s.blocked ?? [],
        shots,
        frame: sizes.length
          ? {
              width: Math.max(...sizes.map((sz) => sz.shownWidth)),
              height: Math.max(...sizes.map((sz) => sz.shownHeight)),
            }
          : null,
      };
    });
}

export function formatSeconds(ms: number | undefined): string | null {
  return ms === undefined ? null : `${(ms / 1000).toFixed(1)} s`;
}
