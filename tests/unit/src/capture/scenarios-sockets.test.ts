import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { installWriteGuard } from "../../../../src/capture/scenarios/guard.js";

let browser: Browser | null = null;
beforeAll(async () => {
  browser = await chromium.launch().catch(() => null);
});
afterAll(() => browser?.close());

const READS = [
  "2",
  JSON.stringify({ event: "pusher:subscribe", data: { channel: "site.1" } }),
  JSON.stringify([null, "1", "phoenix", "heartbeat", {}]),
  JSON.stringify({ type: "subscribe", payload: { query: "subscription { site }" } }),
];
const WRITES = [
  "save",
  JSON.stringify({ event: "client-typing", data: {} }),
  JSON.stringify({ type: "subscribe", payload: { query: "mutation Save { save }" } }),
];

describe("guardSockets", () => {
  it("blocks what may write, keeps the connection and the dev server, then lets go", async (ctx) => {
    if (!browser) return ctx.skip();
    const page = await browser.newPage();
    const sent: string[] = [];
    await page.routeWebSocket(/app\.localhost/, (ws) => {
      ws.onMessage((message) => void sent.push(`${new URL(ws.url()).pathname} ${String(message)}`));
    });
    await page.route("http://app.localhost/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><p>App</p>" }),
    );
    await page.goto("http://app.localhost/");
    const send = (path: string, messages: string[]) =>
      page.evaluate(
        async ([path, messages]) => {
          const ws = new WebSocket(`ws://app.localhost${path}?key=hidden`);
          await new Promise((done) => (ws.onopen = done));
          for (const message of messages) ws.send(message);
          ws.send("2");
        },
        [path, messages] as const,
      );

    const blocked: string[] = [];
    const release = await installWriteGuard(page, blocked, []);
    await send("/live", [...READS, ...WRITES]);
    await expect.poll(() => sent).toEqual([...READS, "2"].map((m) => `/live ${m}`));
    // Adresse sans sa clé.
    await expect.poll(() => blocked).toEqual(WRITES.map(() => "WebSocket ws://app.localhost/live"));

    // Rechargement à chaud, puis page rechargée : toujours gardée.
    sent.length = 0;
    await send("/_next/hmr", ["ready"]);
    await page.reload();
    await send("/live", ["save"]);
    await expect.poll(() => sent).toEqual(["/_next/hmr ready", "/_next/hmr 2", "/live 2"]);

    await release();
    await send("/live", ["save"]);
    await expect.poll(() => sent.slice(3)).toEqual(["/live save", "/live 2"]);
    await page.close();
  }, 30_000);
});
