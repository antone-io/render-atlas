// Sans import : aussi lu par la page du lanceur, qui lit une commande collée avec les mêmes règles.

const VALUE_FLAGS = [
  "--only",
  "--locale",
  "--viewport",
  "--workers",
  "--scale",
  "--config",
  "--port",
  "--states-max",
  "--states-time",
  "--persona",
  "--name",
  "--variants",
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
