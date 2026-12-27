/**
 * Appels à l'API du serveur `render-atlas ui`. La galerie est un export statique :
 * pas de route API Next, tout passe par fetch vers le serveur qui sert la page.
 */
import type { RefreshRequest } from "../../../../../src/report/stale-types.ts";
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

async function call(url: string, init?: RequestInit): Promise<RunStatus> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const body = await res.text();
  if (!res.ok) throw new Error(errorMessage(res.status, body));
  return JSON.parse(body) as RunStatus;
}

/** Toujours en JSON, même sans contenu : le serveur refuse les autres POST. */
const post = (url: string, body: unknown) =>
  call(url, {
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

export function pollRun(since: number): Promise<RunStatus> {
  return call(`${LAUNCHER_API.run}?since=${since}`);
}

export function stopRun(): Promise<RunStatus> {
  return post(LAUNCHER_API.stop, {});
}
