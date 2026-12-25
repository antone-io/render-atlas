import os from "node:os";

import type { ResolvedConfig } from "../config/load-config.js";
import { toSlug } from "../utils/slug.js";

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
  /** Nom de la version (`--name`), absent sans nom. */
  name?: string;
};

const VALUE_FLAGS = [
  "--only", "--locale", "--viewport", "--workers", "--scale", "--config", "--port", "--states-max", "--states-time",
  "--persona", "--name",
];
const BOOLEAN_FLAGS = ["--all", "--states", "--scenarios", "--help", "--no-serve"];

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

/**
 * `all`, une valeur ou une liste séparée par des virgules, vérifiée contre `known`.
 * Flag absent : `defaults` de la config, sinon `fallback`.
 */
function pick(
  flagValue: string | undefined,
  configured: string[] | "all" | undefined,
  known: string[],
  fallback: string[],
  name: { flag: string; field: string },
): string[] {
  const value = flagValue || (Array.isArray(configured) ? configured.join(",") : configured);
  if (!value) return fallback;
  const flag = flagValue ? name.flag : `Config: defaults.${name.field}`;
  const list = value === "all" ? known : value.split(",").filter(Boolean);
  const unknown = list.filter((v) => !known.includes(v));
  if (unknown.length || !list.length) throw new Error(`${flag}: ${known.join(", ")} or all`);
  return list;
}

/** Au-delà, le nom ne tient plus dans la galerie ni dans un nom de dossier. */
const MAX_NAME = 80;

/** Vérifie `--name` : il devient un nom de dossier, il lui faut une lettre ou un chiffre. */
function versionName(value: string): string {
  const name = value.trim();
  if (name.length > MAX_NAME) throw new Error(`--name: ${MAX_NAME} characters max`);
  if (/\p{Cc}/u.test(name)) throw new Error("--name: one line of text");
  if (!toSlug(name)) throw new Error("--name: at least one letter (a-z) or digit");
  return name;
}

/**
 * Flags → options d'une capture. `--all` : tous les écrans, les états, et les scénarios si la
 * config en a. Un flag explicite gagne. Langues et personas inchangées : elles multiplient la durée.
 */
export function captureOptions(flags: Record<string, string>, config: ResolvedConfig): CaptureOptions {
  const viewportNames = Object.keys(config.viewports);
  const defaultViewport = viewportNames.includes("desktop") ? "desktop" : viewportNames[0]!;
  // Moitié des cœurs, plafonnée à 4 : au-delà, `next dev` sature (pages compilées à la demande).
  const { defaults } = config;
  const workers = Number(
    flags.workers || (defaults.workers ?? Math.min(4, Math.max(1, Math.floor(os.cpus().length / 2)))),
  );
  const scale = Number(flags.scale || (defaults.scale ?? 2));
  if (!Number.isInteger(workers) || workers < 1) throw new Error("--workers: integer >= 1");
  if (![1, 2, 3].includes(scale)) throw new Error("--scale: 1, 2 or 3");
  const statesMax = Number(flags["states-max"] ?? defaults.statesMax ?? 40);
  const statesTime = Number(flags["states-time"] ?? defaults.statesTime ?? 120);
  if (!(statesMax >= 1)) throw new Error("--states-max: number >= 1");
  if (!(statesTime >= 5)) throw new Error("--states-time: seconds >= 5");
  const personaIds = config.personas.map((p) => p.id);
  if (flags.persona && !personaIds.length) throw new Error("--persona: no `personas` in the config");
  if (defaults.personas && !personaIds.length)
    throw new Error("Config: defaults.personas: no `personas` in the config");
  return {
    only: flags.only ?? "",
    locales: pick(flags.locale, defaults.locales, config.locales, [config.locales[0]!], {
      flag: "--locale",
      field: "locales",
    }),
    viewports: pick(flags.viewport || (flags.all && "all"), defaults.viewports, viewportNames, [defaultViewport], {
      flag: "--viewport",
      field: "viewports",
    }),
    workers,
    scale,
    states: flags.states || flags.all ? { max: statesMax, timeoutMs: statesTime * 1000 } : null,
    scenarios: Boolean(flags.scenarios || (flags.all && Object.keys(config.scenarios).length)),
    personas: pick(flags.persona, defaults.personas, personaIds, personaIds.slice(0, 1), {
      flag: "--persona",
      field: "personas",
    }),
    ...(flags.name === undefined ? {} : { name: versionName(flags.name) }),
  };
}
