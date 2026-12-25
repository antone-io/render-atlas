import type http from "node:http";

/** Erreur rendue au client avec son code HTTP. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Requête de l'API acceptée ? Host : 127.0.0.1 ou localhost sur le port du serveur (DNS rebinding).
 * POST : JSON seulement, et Origin absent ou local (un autre site ne peut pas lancer de capture).
 */
export function checkApiRequest(req: http.IncomingMessage): HttpError | null {
  const port = req.socket.localPort;
  const allowed = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!allowed.includes(String(req.headers.host ?? "").toLowerCase()))
    return new HttpError(403, "Host not allowed");
  if (req.method !== "POST") return null;
  const type = String(req.headers["content-type"] ?? "")
    .split(";")[0]!
    .trim()
    .toLowerCase();
  if (type !== "application/json")
    return new HttpError(415, "Content-Type must be application/json");
  const origin = req.headers.origin;
  if (origin !== undefined && !allowed.map((h) => `http://${h}`).includes(origin.toLowerCase())) {
    return new HttpError(403, "Origin not allowed");
  }
  return null;
}

export function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(data));
}
