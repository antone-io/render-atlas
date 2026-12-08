# Tests - tests/unit/viewer/features/launcher (3 fichiers, 29 tests)

Page du lanceur `render-atlas ui` (`viewer/src/features/launcher/libs/`).

| Fichier                    | Tests | Description                                                                                                                                     |
| -------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `launcher-form.test.ts`    | 12    | `initialForm` (première langue, `desktop` ou premier écran), `toggleValue` (ordre de la config), `formError` (règles de la CLI), `toRunRequest` |
| `launcher-command.test.ts` | 8     | `buildCommand` (flags hors défauts seulement, `--locale all`, `--states` et ses limites, `--scenarios`), `shellArg` (apostrophes)               |
| `launcher-run.test.ts`     | 9     | `mergeLog` (suite, recouvrement, autre run, reprise), `formatDuration`, `runDuration`, `errorMessage` (400, 409, texte)                         |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/launcher
```
