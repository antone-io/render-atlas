import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Browser, BrowserContext, Page } from "playwright";

import type { AuthState, Viewport } from "../config/types.js";

/** Chromium déjà téléchargé par Playwright (autre version que celle du paquet). */
export function findLocalShell(): string | null {
  const cache = path.join(os.homedir(), ".cache/ms-playwright");
  if (!existsSync(cache)) return null;
  const candidates = readdirSync(cache)
    .filter((d) => /^chromium(_headless_shell)?-\d+$/.test(d))
    .sort((a, b) => Number(b.split("-").pop()) - Number(a.split("-").pop()));
  for (const dir of candidates) {
    for (const bin of [
      "chrome-headless-shell-linux64/chrome-headless-shell",
      "chrome-linux64/chrome",
      "chrome-linux/chrome",
    ]) {
      const full = path.join(cache, dir, bin);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

export async function launchBrowser(): Promise<Browser> {
  let chromium: typeof import("playwright").chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch (error) {
    throw new Error("Playwright is missing: run `npm i -D playwright`", { cause: error });
  }
  // Signaux gérés par la CLI : sinon Playwright quitte le processus dès le navigateur fermé
  // (SIGINT), avant la révocation de la session.
  const signals = { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false };
  try {
    return await chromium.launch(signals);
  } catch (error) {
    const executablePath = findLocalShell();
    if (!executablePath) {
      throw new Error(`Chromium not found: run \`npx playwright install chromium\`.\n${(error as Error).message}`, {
        cause: error,
      });
    }
    return chromium.launch({ ...signals, executablePath });
  }
}

/** CSS posé sur chaque page : animations coupées, éléments ignorés masqués. */
export function hideCss(ignore: string[]): string {
  const hidden = ignore.length ? `${ignore.join(", ")} { display: none !important; }` : "";
  return `*, *::before, *::after {
  animation-duration: 0s !important; animation-delay: 0s !important;
  transition: none !important; caret-color: transparent !important;
}
${hidden}`;
}

/** Pose du CSS sur chaque document ouvert ensuite (contexte entier, ou une seule page). */
export async function addCss(target: BrowserContext | Page, css: string): Promise<void> {
  await target.addInitScript((text: string) => {
    const add = () => {
      const style = document.createElement("style");
      style.textContent = text;
      document.documentElement.appendChild(style);
    };
    if (document.documentElement) add();
    else document.addEventListener("DOMContentLoaded", add);
  }, css);
}

export async function makeContext(
  browser: Browser,
  input: { baseUrl: string; viewport: Viewport; scale: number; auth: AuthState | null; ignore: string[] },
): Promise<BrowserContext> {
  const { origin, hostname } = new URL(input.baseUrl);
  const cookies = (input.auth?.cookies ?? []).map((c) => ({
    domain: hostname,
    path: "/",
    expires: -1,
    httpOnly: false,
    secure: false,
    sameSite: "Lax" as const,
    ...c,
  }));
  const localStorage = input.auth?.localStorage ?? [];
  const context = await browser.newContext({
    viewport: input.viewport,
    deviceScaleFactor: input.scale,
    reducedMotion: "reduce",
    storageState: { cookies, origins: localStorage.length ? [{ origin, localStorage }] : [] },
  });
  await addCss(context, hideCss(input.ignore));
  return context;
}
