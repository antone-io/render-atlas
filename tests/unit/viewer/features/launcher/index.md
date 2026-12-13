# Tests - tests/unit/viewer/features/launcher (4 fichiers, 44 tests)

Page du lanceur `render-atlas ui` (`viewer/src/features/launcher/libs/`).

| Fichier                         | Tests | Description                                                                                                                                                                                                                                    |
| ------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `launcher-form.test.ts`         | 20    | `initialForm` (première langue, `desktop` ou premier écran, première persona ou aucune), `parseScale` (segments, repli 2), `toggleValue` (ordre de la config), `formError` (règles de la CLI, au moins une persona), `toRunRequest` (personas envoyées si choisies), `onlyValue` (pages enfants, ou `$` final sur chaque chemin) |
| `launcher-command.test.ts`      | 10    | `buildCommand` (flags hors défauts seulement, `--locale all`, `--states` et ses limites, `--scenarios`, `# Tests - tests/unit/viewer/features/launcher (4 fichiers, 44 tests)

Page du lanceur `render-atlas ui` (`viewer/src/features/launcher/libs/`).

| Fichier                         | Tests | Description                                                                                                                                                                                                                                    |
| ------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `launcher-form.test.ts`         | 20    | `initialForm` (première langue, `desktop` ou premier écran, première persona ou aucune), `parseScale` (segments, repli 2), `toggleValue` (ordre de la config), `formError` (règles de la CLI, au moins une persona), `toRunRequest` (personas envoyées si choisies), `onlyValue` (pages enfants, ou `$` final sur chaque chemin) |
| `launcher-command.test.ts`      | 10    | `buildCommand` (flags hors défauts seulement, `--locale all`, `--states` et ses limites, `--scenarios`,  final sans pages enfants, `--persona` hors défaut, `all` ou liste), `shellArg` (apostrophes)                                                                                |
| `launcher-form-storage.test.ts` | 5     | `loadForm`, `saveForm`, `restoreForm` (choix gardés par config, langues et écrans inconnus retirés, scénarios absents, mauvais types, stockage absent, JSON cassé ou refusé, personas inconnues retirées)                                                                   |
| `launcher-run.test.ts`          | 9     | `mergeLog` (suite, recouvrement, autre run, reprise), `formatDuration`, `runDuration`, `errorMessage` (400, 409, texte)                                                                                                                        |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/launcher
```
