// Imports relatifs seulement : testé par Vitest depuis la racine du dépôt (sans alias).

/** Date lisible du rapport (« 4 Mar 2026, 10:20 »). Vide : chaîne vide. Invalide : le texte brut, pour ne rien cacher. */
export function formatDate(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

/** Nombre d'images d'un rapport : « 318 images ». */
export function countText(images: number): string {
  return `${images} ${images === 1 ? "image" : "images"}`;
}
