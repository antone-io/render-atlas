import { assertLocalUrl } from "../utils/local-url.js";

export type GraphqlOptions = {
  url: string;
  token?: string;
  variables?: Record<string, unknown>;
  /** Essais si le back est occupé. Défaut : 3. */
  attempts?: number;
  /** Permet une API distante. Défaut : false (le jeton est celui d'un admin local). */
  allowRemote?: boolean;
};

/** Requête GraphQL avec reprise. Rend `data`, lève l'erreur GraphQL si elle existe. */
export async function graphqlQuery<T = Record<string, unknown>>(query: string, options: GraphqlOptions): Promise<T> {
  if (!options.allowRemote) assertLocalUrl(options.url, undefined, "GraphQL url");
  const attempts = options.attempts ?? 3;
  let lastError = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(options.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        },
        body: JSON.stringify({ query, variables: options.variables ?? {} }),
        signal: AbortSignal.timeout(30_000),
      });
      const body = res.ok ? ((await res.json().catch(() => null)) as { data?: T; errors?: Array<{ message: string }> } | null) : null;
      if (body?.errors?.length) throw new Error(`GraphQL: ${body.errors[0]!.message}`);
      if (body?.data) return body.data;
      lastError = `HTTP ${res.status}`;
    } catch (error) {
      if ((error as Error).message.startsWith("GraphQL:")) throw error;
      lastError = (error as Error).message;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
  }
  throw new Error(`GraphQL unreachable (${lastError}): is the back running?`);
}
