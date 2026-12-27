import type { Page } from "playwright";

import { guardSockets } from "./sockets.js";

export type GraphqlOperation = { name: string; mutation: boolean };

/** Opérations GraphQL d'un corps de requête, ou null si ce n'est pas du GraphQL en JSON. */
export function graphqlOperations(body: string | null | undefined): GraphqlOperation[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body ?? "");
  } catch {
    return null;
  }
  const list = (Array.isArray(parsed) ? parsed : [parsed]) as Array<{
    query?: unknown;
    operationName?: unknown;
  } | null>;
  // Un corps JSON avec un champ `query` qui ne ressemble pas à du GraphQL (recherche REST) : pas du GraphQL.
  const isGraphql = (op: { query?: unknown } | null) =>
    typeof op?.query === "string" &&
    /^\s*(?:#[^\n]*\s*)*(?:query|mutation|subscription|fragment|\{)/.test(op.query);
  if (!list.length || !list.every(isGraphql)) return null;
  return list.map((op) => {
    const query = String(op?.query)
      .replace(/#[^\n]*/g, "")
      .trim();
    return {
      name: typeof op?.operationName === "string" ? op.operationName : "?",
      // Un fragment peut précéder l'opération : `mutation` est cherchée après chaque définition.
      mutation: /(?:^|\})\s*mutation\b/.test(query),
    };
  });
}

export type WriteRequest = { method: string; url: string; body?: string | null };

/**
 * Décision de la garde d'écriture : null (laisser passer) ou raison du blocage.
 * `allowWrites` : une entrée qui commence par `/` est un morceau du chemin de l'URL,
 * les autres sont des noms d'opérations GraphQL (`RefreshToken`).
 */
export function writeBlockReason(
  { method, url, body }: WriteRequest,
  allowWrites: string[] = [],
): string | null {
  if (["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) return null;
  const { pathname } = new URL(url);
  if (allowWrites.some((entry) => entry.startsWith("/") && pathname.includes(entry))) return null;
  const allowedOps = new Set(allowWrites.filter((entry) => !entry.startsWith("/")));
  const ops = graphqlOperations(body);
  if (ops) {
    const blocked = ops.filter((op) => op.mutation && !allowedOps.has(op.name));
    return blocked.length ? `mutation ${blocked.map((op) => op.name).join(", ")}` : null;
  }
  // Tout autre envoi (formulaire, REST, multipart d'un envoi de fichier) : une écriture.
  return `${method.toUpperCase()} ${pathname}`;
}

/**
 * Bloque toute écriture de la page et note sa raison dans `blocked`. Une requête GraphQL
 * en lecture (query) passe : la page en a besoin pour s'afficher. `sendBeacon` passe par la même
 * route, les WebSocket par `guardSockets`.
 */
export async function installWriteGuard(
  page: Page,
  blocked: string[],
  allowWrites: string[],
): Promise<() => Promise<void>> {
  const handler = (route: Parameters<Parameters<Page["route"]>[1]>[0]) => {
    const req = route.request();
    const reason = writeBlockReason(
      { method: req.method(), url: req.url(), body: req.postData() },
      allowWrites,
    );
    if (!reason) return route.fallback().catch(() => undefined);
    blocked.push(reason);
    return route.abort("blockedbyclient").catch(() => undefined);
  };
  await page.route("**/*", handler);
  const freeSockets = await guardSockets(page, blocked, allowWrites);
  return async () => {
    await freeSockets();
    await page.unroute("**/*", handler).catch(() => undefined);
  };
}
