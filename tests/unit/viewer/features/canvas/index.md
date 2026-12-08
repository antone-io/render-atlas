# Tests - tests/unit/viewer/features/canvas (2 fichiers, 32 tests)

Vue canevas de la galerie (`viewer/src/features/canvas/libs/`).

| Fichier                 | Tests | Description                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `canvas-layout.test.ts` | 21    | `cssSize` (densité), `layoutColumn` (page, puis scénarios, puis états ; « pas de changement visuel »), `buildCanvasData` (une disposition par langue et écran, ordre de capture des routes et des états), `sizeText`, `fileUrl`, contexte « Copy context » de chaque capture, bloc « Also here » (éléments `alsoOn` : lien vers l'original, ordre de capture, même langue et écran) |
| `canvas-view.test.ts`   | 11    | Zoom (bornes, autour d'un point, cadrage), molette, mini-carte, `searchItems`                                                                                                                                                                                                                                                                                                       |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/canvas
```
