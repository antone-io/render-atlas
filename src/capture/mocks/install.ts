import type { Page, Request, Route } from "playwright";

import type { SampleData } from "../../config/types.js";
import { assertLocalUrl } from "../../utils/local-url.js";
import { graphqlOperations, writeBlockReason } from "../scenarios/guard.js";
import { bodyProblem } from "./registry.js";
import type { MockReply, Mocks } from "./types.js";

/** Réponses simulées d'une même origine (la route, ou un scénario) et leur bilan. */
export type MockLayer = {
  mocks: Mocks;
  /** Noms demandés par la page. */
  called: Set<string>;
  /** Réponses simulées vraiment rendues à la page. */
  answered: Set<string>;
  /** Appels qui n'ont pas pu être simulés : la requête est alors coupée. */
  problems: Set<string>;
};

/** Réponses simulées d'une page : partagées entre sa capture, ses états et ses scénarios. */
export type PageMocks = { layer: MockLayer; data: SampleData; allowedHosts?: string[] };

/** Garde d'écriture active : ce qui part vraiment au serveur passe par elle. */
export type WriteGate = { blocked: string[]; allowWrites: string[] };

export const mockLayer = (mocks: Mocks = {}): MockLayer => ({
  mocks,
  called: new Set(),
  answered: new Set(),
  problems: new Set(),
});

/** Avertissements d'une couche : réponses jamais appelées (faute dans le nom), puis problèmes. */
export function mockWarnings(layer: MockLayer): string[] {
  const unused = Object.keys(layer.mocks).filter((name) => !layer.called.has(name));
  return [...unused.map((name) => `mock never called: ${name}`), ...layer.problems];
}

type Call = { name: string; write: boolean; layer?: MockLayer; reply?: MockReply };
/** Requête lue une fois. `batch` : corps de chaque opération d'un envoi groupé, sinon null. */
type ParsedRequest = { calls: Call[]; batch: unknown[] | null };

/** Nom d'une opération envoyée sans `operationName` : lu dans le texte de la requête. */
const nameInQuery = (query: unknown) =>
  /^\s*(?:#[^\n]*\s*)*(?:query|mutation)\s+(\w+)/.exec(String(query))?.[1] ?? "?";

/** Appels d'une requête, dans l'ordre : un par opération GraphQL, un seul en REST. */
function parseRequest(req: Request, layers: MockLayer[]): ParsedRequest {
  const find = (name: string, write: boolean): Call => {
    const layer = layers.find((l) => Object.hasOwn(l.mocks, name));
    return layer ? { name, write, layer, reply: layer.mocks[name] } : { name, write };
  };
  const body = req.postData();
  const ops = graphqlOperations(body);
  if (!ops) {
    // Un document ou une image au même chemin n'est pas un appel d'API.
    if (!["fetch", "xhr"].includes(req.resourceType())) return { calls: [], batch: null };
    const name = `${req.method()} ${new URL(req.url()).pathname}`;
    return { calls: [find(name, req.method() !== "GET")], batch: null };
  }
  const parsed: unknown = JSON.parse(body!);
  const list = [parsed].flat() as Array<{ query?: unknown }>;
  const calls = ops.map((op, i) =>
    find(op.name === "?" ? nameInQuery(list[i]!.query) : op.name, op.mutation),
  );
  return { calls, batch: Array.isArray(parsed) ? parsed : null };
}

// Première ligne seulement : la suite d'une erreur Playwright liste les en-têtes, donc le jeton.
const firstLine = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0]!;

/** Envoie la vraie requête et rend un corps par appel envoyé. `sent` : lot réduit, sinon null. */
async function fetchReal(route: Route, sent: unknown[] | null, allowedHosts?: string[]) {
  assertLocalUrl(route.request().url(), allowedHosts, "real request");
  // Sans redirection : elle pourrait mener hors des hôtes locaux.
  const response = await route.fetch({
    maxRedirects: 0,
    ...(sent ? { postData: JSON.stringify(sent) } : {}),
  });
  const json: unknown = await response.json().catch(() => {
    throw new Error(`the real response is not JSON (HTTP ${response.status()})`);
  });
  if (sent && !(Array.isArray(json) && json.length === sent.length))
    throw new Error(`the real response is not the expected batch (HTTP ${response.status()})`);
  return { bodies: sent ? (json as unknown[]) : [json], headers: response.headers() };
}

/** En-têtes de la réponse. L'API peut être sur une autre origine que la page, avec cookies. */
function replyHeaders(req: Request, real: Record<string, string>): Record<string, string> {
  const headers = { ...real };
  // Corps réécrit, et cookies déjà posés par `route.fetch`.
  for (const name of ["content-length", "content-encoding", "transfer-encoding", "set-cookie"])
    delete headers[name];
  headers["content-type"] = "application/json";
  const { origin } = req.headers();
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-credentials"] = "true";
    headers["vary"] = "Origin";
  }
  return headers;
}

async function answer(
  route: Route,
  layers: MockLayer[],
  { data, allowedHosts }: Pick<PageMocks, "data" | "allowedHosts">,
  gate?: WriteGate,
): Promise<void> {
  const req = route.request();
  const { calls, batch } = parseRequest(req, layers);
  if (!calls.some((call) => call.layer)) return route.fallback();
  for (const call of calls) call.layer?.called.add(call.name);
  // Appel en cause si une erreur survient.
  let current = calls.find((call) => call.layer)!;
  try {
    const refused = calls.find((call) => call.write && typeof call.reply === "function");
    if (refused) {
      // La vraie requête partirait, même hors de la garde : refusée, permise ou non par `allowWrites`.
      gate?.blocked.push(`mutation ${refused.name}`);
      current = refused;
      throw new Error("a function sends the real request, a write needs fixed data");
    }
    // Partent au serveur : les appels d'une fonction, et ceux du lot qui ne sont pas simulés.
    const sent = calls.flatMap((call, i) =>
      !call.layer || typeof call.reply === "function" ? [i] : [],
    );
    const part = batch && sent.map((i) => batch[i]);
    let real: Awaited<ReturnType<typeof fetchReal>> = { bodies: [], headers: {} };
    if (sent.length) {
      // `route.fetch` ne passe pas par la garde d'écriture : même décision ici, sur ce qui part.
      const body = part ? JSON.stringify(part) : req.postData();
      const reason =
        gate && writeBlockReason({ method: req.method(), url: req.url(), body }, gate.allowWrites);
      if (reason) {
        gate.blocked.push(reason);
        return await route.abort("blockedbyclient");
      }
      real = await fetchReal(route, part, allowedHosts);
    }
    const bodies: unknown[] = [];
    for (const [i, call] of calls.entries()) {
      const realBody = real.bodies[sent.indexOf(i)];
      if (!call.layer) {
        bodies.push(realBody);
        continue;
      }
      current = call;
      const body =
        typeof call.reply === "function" ? await call.reply(realBody, { data }) : call.reply;
      const problem = bodyProblem(call.name, body);
      if (problem) throw new Error(problem);
      bodies.push(body);
    }
    for (const call of calls) call.layer?.answered.add(call.name);
    await route
      .fulfill({
        status: 200,
        headers: replyHeaders(req, real.headers),
        body: JSON.stringify(batch ? bodies : bodies[0]),
      })
      // Page partie ou fermée entre-temps : plus personne n'attend la réponse.
      .catch(() => undefined);
  } catch (error) {
    current.layer!.problems.add(`mock "${current.name}": ${firstLine(error)}`);
    // Coupée, sans repli sur la vraie réponse : la capture ne montrerait pas ce que dit la config.
    await route.abort("failed");
  }
}

/**
 * Pose les réponses simulées sur la page. La première couche qui connaît un nom répond.
 * `gate` : à donner quand la garde d'écriture est posée ; appeler alors après elle, pour qu'une
 * écriture simulée réponde au lieu d'être bloquée. Rend la fonction qui les retire.
 */
export async function installMocks(
  page: Page,
  layers: MockLayer[],
  settings: Pick<PageMocks, "data" | "allowedHosts">,
  gate?: WriteGate,
): Promise<() => Promise<void>> {
  if (!layers.some((layer) => Object.keys(layer.mocks).length)) return async () => undefined;
  const handler = (route: Route) => answer(route, layers, settings, gate).catch(() => undefined);
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler).catch(() => undefined);
}
