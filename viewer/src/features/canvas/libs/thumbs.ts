/**
 * Vignettes du canevas. Vu de loin, il montre des centaines de captures de plusieurs Mpx sur
 * quelques dizaines de pixels : le navigateur les décode en entier à chaque changement de zoom.
 * Clé : l'adresse de l'image, date de capture comprise. Une image refaite a donc une autre vignette.
 */
import { embeddedData, isLive } from "../../../libs/report-source.ts";
import { THUMB_SCALE } from "./view.ts";

export type ThumbRequest = { url: string; width: number };
export type ThumbResult = { url: string; blob: Blob | null };

/** Workers, et images données à chacun : une capture décodée pèse 20 Mo ou plus. */
const WORKERS = 4;
const PER_WORKER = 2;
/** Vignettes gardées (environ 150 ko chacune). */
const KEPT = 800;

type Job = ThumbRequest & { waiting: Set<(src: string | null) => void> };

const ready = new Map<string, string>();
const queue = new Map<string, Job>();
const running = new Map<string, Job>();
const workers: Worker[] = [];
let turn = 0;
let broken = false;

/**
 * Faux en file:// (lecture interdite) ou sans worker : le canevas montre l'image entière. Faux aussi
 * pour une image sans date pendant une capture : réécrite sous la même adresse, l'ancienne vignette
 * resterait.
 */
export function canShrink(url: string): boolean {
  if (broken || typeof Worker === "undefined" || embeddedData()) return false;
  return url.includes("?v=") || !isLive();
}

/** Vignette déjà prête. */
export const thumbOf = (url: string): string | undefined => ready.get(url);

function finish(url: string, blob: Blob | null): void {
  const job = running.get(url);
  if (!job) return;
  running.delete(url);
  const src = blob && URL.createObjectURL(blob);
  if (src) {
    ready.set(url, src);
    const [oldest] = ready;
    if (oldest && ready.size > KEPT) {
      ready.delete(oldest[0]);
      URL.revokeObjectURL(oldest[1]);
    }
  }
  for (const done of job.waiting) done(src);
  next();
}

function start(): Worker {
  const created = new Worker(new URL("./thumb.worker.ts", import.meta.url), { type: "module" });
  created.onmessage = ({ data }: MessageEvent<ThumbResult>) => finish(data.url, data.blob);
  created.onerror = () => {
    broken = true;
    for (const job of [...running.values(), ...queue.values()])
      for (const done of job.waiting) done(null);
    running.clear();
    queue.clear();
  };
  return created;
}

function next(): void {
  for (const [url, job] of queue) {
    if (running.size >= WORKERS * PER_WORKER) return;
    queue.delete(url);
    running.set(url, job);
    const worker = (workers[turn++ % WORKERS] ??= start());
    worker.postMessage({ url, width: job.width } satisfies ThumbRequest);
  }
}

/** Demande la vignette ; `done(null)` : échec. Rend l'annulation (image sortie de la vue). */
export function requestThumb(
  url: string,
  cssWidth: number,
  done: (src: string | null) => void,
): () => void {
  const known = ready.get(url);
  if (known) {
    done(known);
    return () => undefined;
  }
  let job = running.get(url) ?? queue.get(url);
  if (!job) {
    job = { url, width: Math.max(1, Math.round(cssWidth * THUMB_SCALE)), waiting: new Set() };
    queue.set(url, job);
  }
  const { waiting } = job;
  waiting.add(done);
  next();
  return () => {
    waiting.delete(done);
    if (!waiting.size) queue.delete(url);
  };
}
