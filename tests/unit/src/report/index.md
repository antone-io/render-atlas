# Tests - tests/unit/src/report (2 fichiers, 9 tests)

Rapport de `src/report/` : état d'une capture, pages HTML.

| Fichier               | Tests | Description                                                                                                                                                      |
| --------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status.test.ts`      | 5     | `statusOf` : loading > failed > warn > redirect > ok                                                                                                             |
| `write-pages.test.ts` | 4     | `writeReportPages` : pages HTML selon les JSON présents, `_next/` copié, `atlas-data.js` (`</script>` échappé), données en direct (`__live`) ; `writeAtlasData` : réécriture sans `__live` en fin de run ; erreurs sans `summary.json` ou sans visionneuse |

## Lancer les tests

```bash
npx vitest run tests/unit/src/report
```
