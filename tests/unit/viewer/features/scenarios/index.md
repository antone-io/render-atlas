# Tests - tests/unit/viewer/features/scenarios (3 fichiers, 23 tests)

Vue scénarios de la galerie (`viewer/src/features/scenarios/libs/`).

| Fichier               | Tests | Description                                                                                                                                                                 |
| --------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `step-errors.test.ts` | 9     | `stepErrorCount` (total, ancien rapport sans `errors`), `shownErrors` (3 au plus puis « +N more »), `matchesStatus` (filtre `errors`), `errorsLabel`                        |
| `filters.test.ts`     | 12    | `filterRows` (filtres combinés, recherche, `skip`), `statusChoices` (compteurs, `errors` caché s'il ne sert pas), `fieldChoices`, `groupRows`, `uniqueValues`, `routeLabel`, filtre persona |
| `summary.test.ts`     | 2     | `scenarioSummary` : chiffres de l'en-tête (échecs, captures, écritures bloquées distinctes), série vide                                                                     |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/scenarios
```
