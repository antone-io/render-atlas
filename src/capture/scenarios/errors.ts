import type { ConsoleMessage, Page, Response } from "playwright";

import type { ResolvedConfig } from "../../config/load-config.js";
import { assertLocalUrl } from "../../utils/local-url.js";
import { localeUrl } from "../jobs.js";
import { firstLines } from "../page.js";

const MAX_LENGTH = 160;
const MAX_ERRORS = 10;

/** Message court d'une erreur : deux premières lignes non vides, longueur bornée. */
export function shortError(text: unknown): string {
  return firstLines(text).slice(0, MAX_LENGTH);
}

/**
 * Bruit dû à la garde d'écriture : une requête bloquée laisse « ERR_BLOCKED_BY_CLIENT »
 * dans la console, et souvent un « Failed to fetch » de l'app. Ce n'est pas une erreur.
 */
export function isGuardNoise(message: string, blockedDuringStep: boolean): boolean {
  if (/ERR_BLOCKED_BY_CLIENT/i.test(message)) return true;
  return blockedDuringStep && /failed to fetch|networkerror|load failed/i.test(message);
}

/** Erreur d'une réponse : statut HTTP >= 400 ou premier message GraphQL, sinon null. */
export function responseError(input: {
  status: number;
  operation: string;
  graphqlMessage?: string | null;
}): string | null {
  if (input.graphqlMessage) return shortError(`${input.operation}: ${input.graphqlMessage}`);
  if (input.status >= 400) return `${input.operation}: HTTP ${input.status}`;
  return null;
}

/** Erreurs d'une étape, sans le bruit de la garde ni doublon, bornées. */
export function stepErrors(raw: string[], blockedDuringStep: boolean): string[] {
  const kept = raw.filter((m) => m && !isGuardNoise(m, blockedDuringStep));
  return [...new Set(kept)].slice(0, MAX_ERRORS);
}

// Types de requêtes suivis : les appels de l'app et les pages ouvertes. Une image en 404 ne compte pas.
const WATCHED_TYPES = new Set(["fetch", "xhr", "document"]);

export type ErrorWatch = {
  /** Erreurs brutes apparues depuis le dernier appel, réponses lues comprises. */
  take: () => Promise<string[]>;
  stop: () => void;
};

/**
 * Écoute les erreurs de la page (JS, console, réponses en erreur) pour les rendre étape
 * par étape. Même lecture que `watchPage` de `page.ts`, mais les écouteurs se retirent.
 */
export function watchErrors(page: Page): ErrorWatch {
  let found: string[] = [];
  // Lectures asynchrones (corps JSON, arguments console) : attendues avant de rendre la liste.
  let pending: Promise<unknown>[] = [];
  const onPageError = (error: Error) =>
    found.push(shortError(error.message) || shortError(error.stack) || error.name);
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() !== "error") return;
    const fallback = () => shortError(msg.text()) || "(empty console error)";
    pending.push(
      Promise.all(
        msg
          .args()
          .map((arg) =>
            arg.evaluate((v) => (v instanceof Error ? `${v.name}: ${v.message}` : String(v))),
          ),
      )
        .then((parts) => found.push(shortError(parts.join(" ")) || fallback()))
        .catch(() => found.push(fallback())),
    );
  };
  const onResponse = (res: Response) => {
    const req = res.request();
    if (!WATCHED_TYPES.has(req.resourceType())) return;
    let operation = new URL(res.url()).pathname;
    try {
      operation =
        (req.postDataJSON() as { operationName?: string } | null)?.operationName ?? operation;
    } catch {
      // Corps non JSON : le chemin suffit.
    }
    const isJson = (res.headers()["content-type"] ?? "").includes("json");
    const body = isJson ? res.json().catch(() => null) : Promise.resolve(null);
    pending.push(
      body.then((json: { errors?: Array<{ message?: string }> } | null) => {
        const error = responseError({
          status: res.status(),
          operation,
          graphqlMessage: Array.isArray(json?.errors) ? json.errors[0]?.message : null,
        });
        if (error) found.push(error);
      }),
    );
  };
  page.on("pageerror", onPageError);
  page.on("console", onConsole);
  page.on("response", onResponse);
  return {
    take: async () => {
      // Une lecture peut en lancer une autre pendant l'attente : on boucle jusqu'au calme.
      while (pending.length) {
        const batch = pending;
        pending = [];
        await Promise.allSettled(batch);
      }
      const out = found;
      found = [];
      return out;
    },
    stop: () => {
      page.off("pageerror", onPageError);
      page.off("console", onConsole);
      page.off("response", onResponse);
    },
  };
}

const withoutHash = (url: string) => url.split("#")[0]!;

/**
 * Décision après une étape. Sans `navigate` : toute URL autre que celle de départ fait échouer.
 * Avec `navigate` : l'hôte doit rester permis ; rend le nouveau chemin s'il a changé.
 */
export function checkUrl(input: {
  startUrl: string;
  before: string;
  after: string;
  navigate: boolean;
  allowedHosts?: string[];
}): string | undefined {
  const after = withoutHash(input.after);
  if (!input.navigate) {
    if (after !== withoutHash(input.startUrl)) throw new Error(`navigated to ${pathOf(after)}`);
    return undefined;
  }
  assertLocalUrl(after, input.allowedHosts, "page url");
  const path = pathOf(after);
  return path === pathOf(input.before) ? undefined : path;
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

type UrlConfig = Pick<ResolvedConfig, "baseUrl" | "locales" | "localePrefix">;

/** Chemin réel d'un chemin canonique dans une langue (préfixe ajouté comme pour les routes). */
export function localizedPath(urlPath: string, locale: string, config: UrlConfig): string {
  return new URL(localeUrl(config.baseUrl, locale, urlPath, config)).pathname;
}

/** Chemin attendu par `expectUrl` : égalité au slash final près, ou RegExp. */
export function pathMatches(
  actual: string,
  expected: string | RegExp,
  locale: string,
  config: UrlConfig,
): boolean {
  if (expected instanceof RegExp) {
    expected.lastIndex = 0;
    return expected.test(actual);
  }
  const trim = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);
  return trim(actual) === trim(localizedPath(expected, locale, config));
}
