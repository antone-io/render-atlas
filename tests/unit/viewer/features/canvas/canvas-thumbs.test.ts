import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ThumbRequest,
  ThumbResult,
} from "../../../../../viewer/src/features/canvas/libs/thumbs.js";

type FakeWorker = {
  sent: ThumbRequest[];
  onmessage: ((event: { data: ThumbResult }) => void) | null;
  onerror: (() => void) | null;
};

let workers: FakeWorker[] = [];

/** Module relu à chaque test : la file et les vignettes gardées sont à lui. */
async function load() {
  vi.resetModules();
  return import("../../../../../viewer/src/features/canvas/libs/thumbs.js");
}

const url = (n: number) => `/reports/r/page-${n}.png?v=2026-01-01`;
const sent = () => workers.flatMap((w) => w.sent.map((request) => request.url));
/** Le worker qui a reçu cette image répond. */
function answer(target: string, blob: Blob | null = new Blob(["png"])) {
  const worker = workers.find((w) => w.sent.some((request) => request.url === target));
  worker?.onmessage?.({ data: { url: target, blob } });
}

beforeEach(() => {
  workers = [];
  let n = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${++n}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  vi.stubGlobal(
    "Worker",
    class implements FakeWorker {
      sent: ThumbRequest[] = [];
      onmessage: FakeWorker["onmessage"] = null;
      onerror: FakeWorker["onerror"] = null;
      constructor() {
        workers.push(this);
      }
      postMessage(request: ThumbRequest) {
        this.sent.push(request);
      }
    },
  );
  vi.stubGlobal("window", { dispatchEvent: () => true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("requestThumb", () => {
  it("réduit une image une seule fois, puis la rend tout de suite", async () => {
    const { requestThumb, thumbOf } = await load();
    const [a, b, later] = [vi.fn(), vi.fn(), vi.fn()];
    requestThumb(url(1), 1440, a);
    requestThumb(url(1), 1440, b);
    expect(sent()).toEqual([url(1)]);
    expect(workers[0]!.sent[0]!.width).toBe(576);
    answer(url(1));
    expect(a).toHaveBeenCalledWith("blob:1");
    expect(b).toHaveBeenCalledWith("blob:1");
    expect(thumbOf(url(1))).toBe("blob:1");
    requestThumb(url(1), 1440, later);
    expect(later).toHaveBeenCalledWith("blob:1");
    expect(sent()).toHaveLength(1);
  });

  it("image refaite dans le même fichier : autre date, autre vignette", async () => {
    const { requestThumb, thumbOf } = await load();
    requestThumb(url(1), 1440, () => undefined);
    answer(url(1));
    const redone = "/reports/r/page-1.png?v=2026-01-02";
    expect(thumbOf(redone)).toBeUndefined();
    requestThumb(redone, 1440, () => undefined);
    expect(sent()).toEqual([url(1), redone]);
  });

  it("limite les images en cours, et oublie celles sorties de la vue", async () => {
    const { requestThumb } = await load();
    const cancels = Array.from({ length: 12 }, (_, i) =>
      requestThumb(url(i), 1440, () => undefined),
    );
    expect(sent()).toHaveLength(8);
    cancels[8]!();
    answer(url(0));
    expect(sent()).toContain(url(9));
    expect(sent()).not.toContain(url(8));
  });

  it("échec : rend null, et la file continue", async () => {
    const { requestThumb, thumbOf } = await load();
    const done = vi.fn();
    requestThumb(url(1), 1440, done);
    answer(url(1), null);
    expect(done).toHaveBeenCalledWith(null);
    expect(thumbOf(url(1))).toBeUndefined();
  });

  it("libère la plus ancienne vignette au-delà de la limite", async () => {
    const { requestThumb, thumbOf } = await load();
    for (let i = 0; i <= 800; i++) {
      requestThumb(url(i), 1440, () => undefined);
      answer(url(i));
    }
    expect(thumbOf(url(0))).toBeUndefined();
    expect(thumbOf(url(1))).toBe("blob:2");
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:1");
  });
});

describe("canShrink", () => {
  it("worker en panne : images entières, et rien ne reste en attente", async () => {
    const { canShrink, requestThumb } = await load();
    const done = vi.fn();
    expect(canShrink(url(1))).toBe(true);
    requestThumb(url(1), 1440, done);
    workers[0]!.onerror?.();
    expect(done).toHaveBeenCalledWith(null);
    expect(canShrink(url(1))).toBe(false);
  });

  it("faux en file://, et pour une image sans date pendant une capture", async () => {
    const { canShrink } = await load();
    const { setServedLive } = await import("../../../../../viewer/src/libs/report-source.js");
    expect(canShrink("/reports/r/page.png")).toBe(true);
    setServedLive(true);
    expect(canShrink("/reports/r/page.png")).toBe(false);
    expect(canShrink(url(1))).toBe(true);
    vi.stubGlobal("window", { __ATLAS_DATA__: {} });
    expect(canShrink(url(1))).toBe(false);
  });
});
