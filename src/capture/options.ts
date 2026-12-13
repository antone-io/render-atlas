import os from "node:os";

import type { ResolvedConfig } from "../config/load-config.js";

export type CaptureOptions = {
  only: string;
  locales: string[];
  viewports: string[];
  workers: number;
  scale: number;
  /** `--states` : null si absent. */
  states: { max: number; timeoutMs: number } | null;
  scenarios: boolean;
  /** Ids des personas choisies (`--persona`), vide sans `personas` dans la config. */
  personas: string[];
};

const VALUE_FLAGS = [
  "--only", "--locale", "--viewport", "--workers", "--scale", "--config", "--port", "--states-max", "--states-time",
  "--persona",
];
const BOOLEAN_FLAGS = ["--states", "--scenarios", "--help", "--no-serve"];

/** Lit `--flag valeur` et `--flag=valeur`. Rend les options et les arguments restants. */
export function readFlags(argv: string[], valueFlags = VALUE_FLAGS) {
  const flags: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      rest.push(arg);
      continue;
    }
    const [flag, inline] = arg.split(/=(.*)/s) as [string, string | undefined];
    if (BOOLEAN_FLAGS.includes(flag)) {
      flags[flag.slice(2)] = "true";
      continue;
    }
    if (!valueFlags.includes(flag)) throw new Error(`Unknown option: ${arg}`);
    const value = inline ?? argv[++i];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    flags[flag.slice(2)] = value;
  }
  return { flags, rest };
}

/** `all`, une valeur ou une liste séparée par des virgules, vérifiée contre `known`. */
function pick(value: string | undefined, known: string[], fallback: string[], flag: string): string[] {
  if (!value) return fallback;
  const list = value === "all" ? known : value.split(",").filter(Boolean);
  const unknown = list.filter((v) => !known.includes(v));
  if (unknown.length || !list.length) throw new Error(`${flag}: ${known.join(", ")} or all`);
  return list;
}

export function captureOptions(flags: Record<string, string>, config: ResolvedConfig): CaptureOptions {
  const viewportNames = Object.keys(config.viewports);
  const defaultViewport = viewportNames.includes("desktop") ? "desktop" : viewportNames[0]!;
  // Moitié des cœurs, plafonnée à 4 : au-delà, `next dev` sature (pages compilées à la demande).
  const workers = flags.workers ? Number(flags.workers) : Math.min(4, Math.max(1, Math.floor(os.cpus().length / 2)));
  const scale = flags.scale ? Number(flags.scale) : 2;
  if (!Number.isInteger(workers) || workers < 1) throw new Error("--workers: integer >= 1");
  if (![1, 2, 3].includes(scale)) throw new Error("--scale: 1, 2 or 3");
  const statesMax = Number(flags["states-max"] ?? 40);
  const statesTime = Number(flags["states-time"] ?? 120);
  if (!(statesMax >= 1)) throw new Error("--states-max: number >= 1");
  if (!(statesTime >= 5)) throw new Error("--states-time: seconds >= 5");
  const personaIds = config.personas.map((p) => p.id);
  if (flags.persona && !personaIds.length) throw new Error("--persona: no `personas` in the config");
  return {
    only: flags.only ?? "",
    locales: pick(flags.locale, config.locales, [config.locales[0]!], "--locale"),
    viewports: pick(flags.viewport, viewportNames, [defaultViewport], "--viewport"),
    workers,
    scale,
    states: flags.states ? { max: statesMax, timeoutMs: statesTime * 1000 } : null,
    scenarios: Boolean(flags.scenarios),
    personas: pick(flags.persona, personaIds, personaIds.slice(0, 1), "--persona"),
  };
}
