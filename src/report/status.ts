import type { PageResult } from "./types.js";

export type CaptureStatus = "ok" | "redirect" | "warn" | "loading" | "failed";

export const REDIRECT_PREFIX = "redirected to";

/** État d'une capture : loading > failed > warn > redirect > ok. */
export function statusOf(result: Pick<PageResult, "loading" | "ok" | "warnings" | "error">): CaptureStatus {
  if (result.loading) return "loading";
  if (!result.ok) return "failed";
  const warnings = result.warnings ?? [];
  if (result.error || warnings.some((w) => !w.startsWith(REDIRECT_PREFIX))) return "warn";
  if (warnings.length) return "redirect";
  return "ok";
}

export const STATUS: Record<CaptureStatus, { label: string; badge: string; tone: "success" | "info" | "warning" | "neutral" | "danger" }> = {
  ok: { label: "OK", badge: "OK", tone: "success" },
  redirect: { label: "Redirected", badge: "Redirected", tone: "info" },
  warn: { label: "Warnings", badge: "Warning", tone: "warning" },
  loading: { label: "Loading", badge: "Loading", tone: "neutral" },
  failed: { label: "Failed", badge: "Failed", tone: "danger" },
};
