# Tests - tests/unit/viewer/features/gallery (1 fichier, 16 tests)

Vue Pages de la galerie (`viewer/src/features/gallery/libs/`).

| Fichier                 | Tests | Description                                                                                                                                                                                                |
| ----------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gallery-items.test.ts` | 16    | `toItems` (tri, groupe, état), `filterItems` (filtres, recherche, filtre ignoré pour les compteurs), `countBy`, `groupItems`, `uniqueValues`, `captureNotes`, `isNarrow`, `formatDuration`, `summaryStats`, filtre persona, `personaPrefix` ; images obsolètes (marque, filtre) |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/gallery
```
