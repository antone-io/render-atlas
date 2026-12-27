/**
 * Appels à l'API du serveur `render-atlas ui`. La galerie est un export statique :
 * pas de route API Next, tout passe par fetch vers le serveur qui sert la page.
 */
import type {
  RefreshRequest,
  RemoveRequest,
  UndoRequest,
  UndoResult,
} from "../../../../../src/report/stale-types.ts";
import type {
  LauncherInfo,
  RunRequest,
  RunStatus,
} from "../../../../../src/server/launcher-types.ts";

import { LAUNCHER_API } from "./routes.ts";
import { errorMessage } from "./run.ts";

function isLauncherInfo(value: unknown): value is LauncherInfo {
  const info = value as Partial<LauncherInfo> | null;
  return Boolean(
    info && info.version === 1 && Array.isArray(info.locales) && Array.isArray(info.viewports),
  );
}

/** Infos du lanceur ; null hors mode ui (file://, `render-atlas view`, `next dev`). */
export async function fetchLauncherInfo(): Promise<LauncherInfo | null> {
  if (typeof window === "undefined" || window.location.protocol === "file:") return null;
  try {
    const res = await fetch(LAUNCHER_API.info, { cache: "no-store" });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return isLauncherInfo(data) ? data : null;
  } catch {
    return null;
  }
}

async function call<T = RunStatus>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const body = await res.text();
  if (!res.ok) throw new Error(errorMessage(res.status, body));
  return JSON.parse(body) as T;
}

/** Toujours en JSON, même sans contenu : le serveur refuse les autres POST. */
const post = <T = RunStatus>(url: string, body: unknown) =>
  call<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export function startRun(request: RunRequest): Promise<RunStatus> {
  return post(LAUNCHER_API.run, request);
}

/** Refait des pages d'un rapport existant. */
export function startRefresh(request: RefreshRequest): Promise<RunStatus> {
  return post(LAUNCHER_API.refresh, request);
}

/** Annule ou refait la dernière action d'un rapport. */
export function moveHistory(request: UndoRequest): Promise<UndoResult> {
  return post<UndoResult>(LAUNCHER_API.undo, request);
}

/** Retire des variantes ou des scénarios d'un rapport. */
export function removeShown(request: RemoveRequest): Promise<UndoResult> {
  return post<UndoResult>(LAUNCHER_API.remove, request);
}

export function pollRun(since: number): Promise<RunStatus> {
  return call(`${LAUNCHER_API.run}?since=${since}`);
}

export function stopRun(): Promise<RunStatus> {
  return post(LAUNCHER_API.stop, {});
}
