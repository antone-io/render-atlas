/**
 * Garde d'écriture des WebSocket : `page.route` ne les voit pas, et ceux de la page sont déjà ouverts
 * quand la garde arrive. `send` est donc remplacé dans la page.
 */
import type { Page } from "playwright";

const REPORT = "__renderAtlasBlocked";

/** Où noter les envois bloqués d'une page : la dernière garde posée. */
const sinks = new WeakMap<Page, string[]>();

/**
 * Laisse passer la vie de la connexion (ping, abonnement) et les lectures GraphQL. Tout autre message
 * est une écriture possible : il n'est pas envoyé. Tourne dans la page.
 */
function guardSend({ allowedOps, report }: { allowedOps: string[]; report: string }): void {
  const proto = WebSocket.prototype as WebSocket & { __atlasSend?: WebSocket["send"] };
  proto.__atlasSend ??= proto.send;
  const send = proto.__atlasSend;
  const LIFE =
    /^(ping|pong|heartbeat|phx_heartbeat|phx_join|phx_leave|connection_init|connection_terminate|connect|complete|stop|subscribe|unsubscribe|pusher:.*)$/i;
  type Message = Record<string, unknown> | null;
  const isRead = (data: unknown): boolean => {
    if (typeof data !== "string") return false;
    // Engine.IO et texte brut : connexion et battement (`2`, `3probe`, `40`).
    if (/^\s*$|^(2|3)(probe)?$|^(40|41|5)\b|^(ping|pong)$/i.test(data)) return true;
    let message: Message;
    try {
      message = JSON.parse(data) as Message;
    } catch {
      return false;
    }
    if (!message || typeof message !== "object") return false;
    // Phoenix : [join, ref, topic, event, payload].
    const kind = Array.isArray(message)
      ? message[3]
      : (message.type ?? message.event ?? message.command ?? message.action);
    const payload = (Array.isArray(message) ? message[4] : (message.payload ?? message)) as Message;
    if (typeof payload?.query === "string") {
      const query = payload.query.replace(/#[^\n]*/g, "");
      return (
        !/(?:^|\})\s*mutation\b/.test(query.trim()) ||
        allowedOps.includes(String(payload.operationName))
      );
    }
    return LIFE.test(String(kind ?? ""));
  };
  /** Rechargement à chaud (Next.js, Vite) : bloqué, le serveur de dev recharge la page en boucle. */
  const isDev = ({ url, protocol }: WebSocket) =>
    new URL(url).pathname.includes("/_next/") || protocol.startsWith("vite-");
  proto.send = function (this: WebSocket, data) {
    if (isDev(this) || isRead(data)) return send.call(this, data);
    const tell = (window as unknown as Record<string, ((url: string) => void) | undefined>)[report];
    tell?.(this.url.split("?")[0]!);
  };
}

function freeSend(): void {
  const proto = WebSocket.prototype as WebSocket & { __atlasSend?: WebSocket["send"] };
  if (proto.__atlasSend) proto.send = proto.__atlasSend;
}

/**
 * Pose la garde dans la page et ses iframes, maintenant et après chaque rechargement. Un script
 * d'ouverture ne se retire pas : après la garde, un rechargement de cette page reste gardé.
 */
export async function guardSockets(
  page: Page,
  blocked: string[],
  allowWrites: string[],
): Promise<() => Promise<void>> {
  const args = { allowedOps: allowWrites.filter((op) => !op.startsWith("/")), report: REPORT };
  if (!sinks.has(page)) {
    await page.exposeFunction(REPORT, (url: string) => {
      sinks.get(page)?.push(`WebSocket ${url}`);
    });
    await page.addInitScript(guardSend, args);
  }
  sinks.set(page, blocked);
  const everywhere = (run: (frame: ReturnType<Page["mainFrame"]>) => Promise<unknown>) =>
    Promise.all(page.frames().map((frame) => run(frame).catch(() => undefined)));
  await everywhere((frame) => frame.evaluate(guardSend, args));
  return async () => {
    await everywhere((frame) => frame.evaluate(freeSend));
  };
}
