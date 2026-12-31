/**
 * Nombre d'images d'un rapport : pages, scénarios et états. Un seul calcul pour la liste des
 * versions, le canevas et la CLI, sinon deux écrans donnent deux nombres pour le même rapport.
 * Sans module Node : la visionneuse l'utilise aussi.
 */
type Shot = { file?: string | null };

/** Forme minimale de `summary.json`, `scenarios.json` et `states.json`. */
export type ImageSources = {
  results?: readonly Shot[];
  scenarios?: ReadonlyArray<{ steps: readonly Shot[] }>;
  states?: ReadonlyArray<{ states: Record<string, Shot | undefined> }>;
};

/**
 * Compte les fichiers, chacun une fois : le canevas montre une même image à plusieurs endroits
 * (« Also here »). Capture en échec, ou état sans changement visuel : pas de fichier, pas comptée.
 */
export function countImages({ results = [], scenarios = [], states = [] }: ImageSources): number {
  const files = new Set<string>();
  const add = (shot: Shot | undefined) => {
    if (shot?.file) files.add(shot.file);
  };
  for (const result of results) add(result);
  for (const { steps } of scenarios) for (const step of steps) add(step);
  for (const item of states) for (const shot of Object.values(item.states)) add(shot);
  return files.size;
}
