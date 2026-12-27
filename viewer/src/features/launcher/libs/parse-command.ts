// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).
import { readFlags } from "../../../../../src/capture/flags.ts";
import type { LauncherInfo } from "../../../../../src/server/launcher-types.ts";
import {
  formError,
  initialForm,
  parseScale,
  personaIds,
  SCALES,
  wholeAppForm,
  type LauncherForm,
} from "./form.ts";

/** Mots permis avant `render-atlas` : `npx -y render-atlas`, `pnpm exec render-atlas`… */
const RUNNERS = /^(npx|npm|pnpm|yarn|bunx?|exec|dlx|-y|--yes|--)$/;
const PACKAGE = /^(@antone-io\/)?render-atlas$/;

/**
 * Commande → arguments, comme un shell : apostrophes, guillemets, `\`, et `\` en fin de ligne.
 * Rien n'est exécuté ni remplacé (`$HOME`, `*` restent du texte).
 */
export function splitCommand(text: string): string[] {
  const args: string[] = [];
  let current: string | null = null;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    const next = text[i + 1];
    if (char === "\\" && quote !== "'" && next !== undefined) {
      // Entre guillemets, `\` ne protège que quelques caractères, comme dans bash.
      if (quote === '"' && !'"\\$`\n'.includes(next)) current = (current ?? "") + char;
      else {
        if (next !== "\n") current = (current ?? "") + next;
        i++;
      }
    } else if (quote) {
      if (char === quote) quote = null;
      else current = (current ?? "") + char;
    } else if (char === "'" || char === '"') {
      quote = char;
      current ??= "";
    } else if (/\s/.test(char)) {
      if (current !== null) args.push(current);
      current = null;
    } else current = (current ?? "") + char;
  }
  if (quote) throw new Error(`Missing closing ${quote}`);
  if (current !== null) args.push(current);
  return args;
}

/** Arguments après `render-atlas capture`. Une commande réduite à ses options est acceptée. */
function captureArgs(text: string): string[] {
  const args = splitCommand(text);
  if (!args.length) throw new Error("Write a render-atlas command.");
  const at = args.findIndex((arg) => PACKAGE.test(arg));
  if (at < 0) {
    if (args[0]!.startsWith("--")) return args;
    throw new Error("The command starts with render-atlas (npx is optional).");
  }
  const before = args.slice(0, at).find((arg) => !RUNNERS.test(arg));
  if (before) throw new Error(`Unexpected before render-atlas: ${before}`);
  const [command, ...rest] = args.slice(at + 1);
  if (command === undefined || command.startsWith("-")) return args.slice(at + 1);
  if (command !== "capture")
    throw new Error(`Only render-atlas capture runs here, not ${command}.`);
  return rest;
}

/** Liste d'un flag, dans l'ordre de la config comme les cases du formulaire. */
function listOf(value: string | undefined, known: string[], fallback: string[], flag: string) {
  if (!value) return fallback;
  if (value === "all") return [...known];
  const list = value.split(",").filter(Boolean);
  if (!list.length || list.some((v) => !known.includes(v)))
    throw new Error(
      known.length ? `${flag}: ${known.join(", ")} or all` : `${flag}: none in config`,
    );
  return known.filter((v) => list.includes(v));
}

/**
 * `--only` → champ et case « pages enfants ». Chaque chemin finit par `$` : case décochée et chemins
 * sans `$`, comme si on les avait saisis dans le formulaire. Sinon, texte gardé tel quel.
 */
function onlyFields(value: string): Pick<LauncherForm, "only" | "children"> {
  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const exact = parts.length > 0 && parts.every((part) => /^(\/|https?:\/\/).*\$$/.test(part));
  return exact
    ? { only: parts.map((part) => part.slice(0, -1)).join(","), children: false }
    : { only: value.trim(), children: true };
}

/**
 * Commande écrite ou collée → formulaire : l'inverse de `buildCommand`. Mêmes règles que la CLI, un
 * flag absent prend son défaut. Lève une erreur lisible si la commande ne peut pas partir d'ici.
 */
export function parseCommand(text: string, info: LauncherInfo): LauncherForm {
  const { flags, rest } = readFlags(captureArgs(text));
  if (rest.length) throw new Error(`Unexpected: ${rest[0]}`);
  if (flags.variants !== undefined) throw new Error("--variants: only with render-atlas refresh.");
  if (flags.help) throw new Error("--help starts no capture.");
  if (flags.config && flags.config.replace(/^\.\//, "") !== info.configFile)
    throw new Error(`--config: this launcher uses ${info.configFile}`);
  if (flags.scenarios && !info.scenarios)
    throw new Error("--scenarios: no scenarios in the config");
  if (flags.scale && !SCALES.includes(Number(flags.scale) as (typeof SCALES)[number]))
    throw new Error("--scale: 1, 2 or 3");

  // `--no-serve` et `--port` ne changent rien ici : cette page sert déjà la galerie.
  const start = initialForm(info);
  const base = flags.all ? wholeAppForm(start, info) : start;
  const form: LauncherForm = {
    ...base,
    ...onlyFields(flags.only ?? ""),
    name: (flags.name ?? "").trim(),
    locales: listOf(flags.locale, info.locales, base.locales, "--locale"),
    viewports: listOf(flags.viewport, info.viewports, base.viewports, "--viewport"),
    personas: listOf(flags.persona, personaIds(info), base.personas, "--persona"),
    workers: flags.workers || base.workers,
    scale: flags.scale ? parseScale(flags.scale) : base.scale,
    states: base.states || Boolean(flags.states),
    statesMax: flags["states-max"] ?? base.statesMax,
    statesTime: flags["states-time"] ?? base.statesTime,
    scenarios: base.scenarios || Boolean(flags.scenarios),
  };
  const problem = formError(form, info);
  if (problem) throw new Error(problem);
  return form;
}
