# Tests - tests/unit/viewer/features/canvas (4 fichiers, 61 tests)

Vue canevas de la galerie (`viewer/src/features/canvas/libs/`).

| Fichier                  | Tests | Description                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `canvas-layout.test.ts`  | 31    | `cssSize` (densité), `layoutSection` (page, puis scénarios, puis états à la suite, grands éléments à 100 %, section élargie si elle a trop d'états), `buildCanvas` (toutes les vues d'une route dans sa section, noms des vues, zones du site, sections sans chevauchement, ids stables, ordre de capture), `sizeText`, contexte « Copy context », bloc « Also here » (lien vers l'original de la même vue) ; image rafraîchie : même id ; image reprise dans le même fichier : date, hauteur et mesure nouvelles |
| `canvas-view.test.ts`    | 18    | Zoom (bornes, autour d'un point, cadrage), molette, mini-carte, `searchItems` (plusieurs mots), captures montées près de la vue (`nextCull`, `isShown`), capture sous un point ou au centre ; `badgeSize` (texte, icône, rien) ; `onScreen` (cadre d'une capture dans la fenêtre) |
| `canvas-filters.test.ts` | 6     | `countText`, `hitsText`, `withPersona` (persona jointe à la langue), `localeOrder` (ordre des lignes) ; `withPageId` (page à refaire, filtre « Outdated ») |
| `canvas-memory.test.ts`  | 6     | Capture gardée entre deux versions : `readMemory`, `writeMemory` (stockage cassé ou refusé), `findSaved` (même capture, sinon la page de la route, dans la même vue, sinon le même écran)                                                                                                                                                                                                                   |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/canvas
```
