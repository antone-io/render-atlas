
import { cpSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Vues écrites dans le rapport, avec le JSON qui les rend utiles. */
const VIEWS = [
  { name: "index", source: "index.html", needs: "summary.json" },
  { name: "states", source: "states/index.html", needs: "states.json" },
  { name: "scenarios", source: "scenarios/index.html", needs: "scenarios.json" },
  { name: "canvas", source: "canvas/index.html", needs: "summary.json" },
] as const;

const DATA_FILES = ["summary.json", "states.json", "scenarios.json"];

/** Données d'un run en cours : les JSON, pas encore écrits sur le disque. */
export type LiveData = Record<string, unknown> & { "summary.json": unknown };

/**
 * Écrit `atlas-data.js`. `live` : capture en cours, la visionneuse relit le fichier toutes les
 * secondes (`__live`). Écriture puis renommage : jamais de fichier lu à moitié.
 */
export function writeAtlasData(reportDir: string, data: Record<string, unknown>, live: boolean): void {
  // `<` échappé : un texte de page avec `</script>` ne peut pas fermer la balise.
  const json = JSON.stringify(live ? { ...data, __live: true } : data).replace(/</g, "\\u003c");
  const file = path.join(reportDir, "atlas-data.js");
  writeFileSync(`${file}.tmp`, `window.__ATLAS_DATA__ = ${json};\n`);
  renameSync(`${file}.tmp`, file);
}

/**
 * Écrit la galerie dans le dossier du rapport : `index.html`, `states.html`,
 * `scenarios.html`, `canvas.html`, le JS et le CSS (`_next/`) et `atlas-data.js`.
 * Les pages s'ouvrent en file:// : chemins relatifs, données dans un script (fetch interdit).
 * Rend les chemins des pages écrites.
 */
export function writeReportPages(reportDir: string, viewerDir: string, live?: LiveData): string[] {
  if (!existsSync(path.join(viewerDir, "index.html"))) {
    throw new Error(`Viewer is missing in ${viewerDir}: build the package`);
  }
  const data: Record<string, unknown> = live ? { ...live } : {};
  if (!live) {
    for (const name of DATA_FILES) {
      const file = path.join(reportDir, name);
      if (existsSync(file)) data[name] = JSON.parse(readFileSync(file, "utf8"));
    }
  }
  if (!data["summary.json"]) throw new Error(`No summary.json in ${reportDir}`);
  writeAtlasData(reportDir, data, Boolean(live));
  rmSync(path.join(reportDir, "_next"), { recursive: true, force: true });
  cpSync(path.join(viewerDir, "_next"), path.join(reportDir, "_next"), { recursive: true });
  const written: string[] = [];
  for (const view of VIEWS) {
    const target = path.join(reportDir, `${view.name}.html`);
    if (!data[view.needs]) {
      rmSync(target, { force: true });
      continue;
    }
    cpSync(path.join(viewerDir, view.source), target);
    written.push(target);
  }
  return written;
}
