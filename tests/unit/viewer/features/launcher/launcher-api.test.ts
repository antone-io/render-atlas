import { afterEach, describe, expect, it, vi } from "vitest";

import {
  startRefresh,
  startRun,
  stopRun,
} from "../../../../../viewer/src/features/launcher/libs/api.js";

const calls = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));

afterEach(() => {
  vi.unstubAllGlobals();
  calls.mockClear();
});

describe("launcher API", () => {
  // Le serveur refuse un POST sans JSON (415) : le bouton Stop ne faisait rien.
  it("sends every POST as JSON, stop included", async () => {
    vi.stubGlobal("fetch", calls);
    await startRun({});
    await stopRun();
    await startRefresh({ report: "one", pages: ["en/desktop/a"] });
    expect(calls.mock.calls.map(([url]) => url)).toEqual(["/api/run", "/api/stop", "/api/refresh"]);
    for (const [, init] of calls.mock.calls) {
      expect(init).toMatchObject({
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      expect(() => JSON.parse(String(init.body))).not.toThrow();
    }
  });
});
