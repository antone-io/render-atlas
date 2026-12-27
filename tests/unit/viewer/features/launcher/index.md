# Tests - tests/unit/viewer/features/launcher (6 fichiers, 59 tests)

Page du lanceur `render-atlas ui` (`viewer/src/features/launcher/libs/`).

| Fichier                         | Tests | Description                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `launcher-form.test.ts`         | 24    | `initialForm` (première langue, `desktop` ou premier écran, première persona ou aucune, `defaults` de la config), `parseScale` (segments, repli 2), `toggleValue` (ordre de la config), `formError` (règles de la CLI, au moins une persona), `toRunRequest` (personas envoyées si choisies), `onlyValue` (pages enfants, ou `$` final sur chaque chemin), `wholeAppForm`, `isWholeApp`, nom de la version |
| `launcher-command.test.ts`      | 13    | `buildCommand` (flags hors défauts seulement, `--locale all`, `--states` et ses limites, `--scenarios`, `$` final sans pages enfants, `--persona` hors défaut, `all` ou liste, `--name`, `--all` pour toute l'application), `shellArg` (apostrophes)                                                                                                                                                       |
| `launcher-form-storage.test.ts` | 5     | `loadForm`, `saveForm`, `restoreForm` (choix gardés par config, langues et écrans inconnus retirés, scénarios absents, mauvais types, stockage absent, JSON cassé ou refusé, personas inconnues retirées)                                                                                                                                                                                                  |
| `launcher-run.test.ts`          | 9     | `mergeLog` (suite, recouvrement, autre run, reprise), `formatDuration`, `runDuration`, `errorMessage` (400, 409, texte)                                                                                                                                                                                                                                                                                    |
| `launcher-parse-command.test.ts` | 7 | `splitCommand` (guillemets, échappements, suite de ligne), `parseCommand` (inverse de `buildCommand`, commande collée avec `npx`, `--no-serve` et `--port` ignorés, erreurs claires) |
| `launcher-api.test.ts` | 1 | Chaque POST part en JSON, « Stop » compris (sinon le serveur répond 415) |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/launcher
```
