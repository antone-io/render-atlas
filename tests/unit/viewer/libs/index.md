# Tests - tests/unit/viewer/libs (2 fichiers, 14 tests)

Outils partagés de la galerie (`viewer/src/libs/`).

| Fichier                   | Tests | Description                                                                                                                                                                                                                           |
| ------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `capture-context.test.ts` | 11    | Texte de « Copy context » (format Render Picker) : `formatCaptureContext` (page, état, scénario, ligne `Frame:`), dossier du rapport, chemin absolu en file://, `pageContext`, `scenarioContext`, `stateContext` (frame d'une iframe) |
| `format.test.ts`          | 3     | `formatDate` (vide, invalide gardé tel quel, date valide mise en forme)                                                                                                                                                               |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/libs
```
