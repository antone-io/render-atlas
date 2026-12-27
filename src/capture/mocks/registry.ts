import type { Mocks } from "./types.js";

const OPERATION = /^[A-Za-z_]\w*$/;
const REST = /^(GET|POST|PUT|PATCH|DELETE) \/[^\s?#]*$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Problème d'un corps simulé (données fixes, ou résultat d'une fonction), sinon null. */
export function bodyProblem(name: string, body: unknown): string | null {
  if (body === undefined) return "no response body";
  try {
    if (JSON.stringify(body) === undefined) return "the response must be JSON data";
  } catch {
    // Référence circulaire ou BigInt.
    return "the response must be JSON data";
  }
  // L'oubli du niveau `data` donnerait une page vide sans explication.
  if (OPERATION.test(name) && !(isObject(body) && ("data" in body || "errors" in body)))
    return "a GraphQL response needs { data: … } or { errors: […] }";
  return null;
}

/** Problèmes d'une liste de réponses simulées (liste vide : valide). */
export function mocksProblems(mocks: unknown): string[] {
  if (mocks === undefined) return [];
  if (!isObject(mocks)) return ["mocks must be an object"];
  const problems: string[] = [];
  for (const [name, reply] of Object.entries(mocks)) {
    const where = `mock "${name}"`;
    if (!OPERATION.test(name) && !REST.test(name)) {
      problems.push(
        `${where}: the key must be a GraphQL operation name (GetSite) or a method and a path without query (GET /api/sites)`,
      );
      continue;
    }
    if (typeof reply === "function") {
      if (REST.test(name) && !name.startsWith("GET "))
        problems.push(`${where}: a function sends the real request, a write needs fixed data`);
      continue;
    }
    const problem = bodyProblem(name, reply);
    if (problem) problems.push(`${where}: ${problem}`);
  }
  return problems;
}

/** `mocks` de la config : réponses simulées par route canonique. */
export function checkMocks(value: Record<string, Mocks> | undefined): Record<string, Mocks> {
  if (value === undefined) return {};
  if (!isObject(value)) throw new Error("Config: `mocks` must be an object");
  for (const [route, mocks] of Object.entries(value)) {
    if (!route.startsWith("/"))
      throw new Error(`Config: \`mocks\` key must be a route that starts with / (got "${route}")`);
    const problems = mocksProblems(mocks);
    if (problems.length) throw new Error(`Config: \`mocks["${route}"]\`: ${problems.join("; ")}`);
  }
  return value;
}
