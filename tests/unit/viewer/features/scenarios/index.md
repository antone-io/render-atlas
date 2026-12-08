# Tests - tests/unit/viewer/features/scenarios (1 fichier, 9 tests)

Vue scénarios de la galerie (`viewer/src/features/scenarios/libs/`).

| Fichier               | Tests | Description                                                                                                                                          |
| --------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `step-errors.test.ts` | 9     | `stepErrorCount` (total, ancien rapport sans `errors`), `shownErrors` (3 au plus puis « +N more »), `matchesStatus` (filtre `errors`), `errorsLabel` |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/features/scenarios
```
