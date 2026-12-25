# Tests - tests/unit/src/report (3 fichiers, 14 tests)

Rapport de `src/report/` : état d'une capture, pages HTML, rapport sans `summary.json`.

| Fichier               | Tests | Description                                                                                                                                                      |
| --------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status.test.ts`      | 5     | `statusOf` : loading > failed > warn > redirect > ok                                                                                                             |
| `read-report.test.ts` | 5     | `readLiveData` (absent ou cassé → null), `readLiveJson` (résumé marqué `interrupted` hors capture en cours), `recoverReport` (capture en cours refusée, capture tuée réparée, rapport fini intact) |
| `write-pages.test.ts` | 4     | `writeReportPages` : pages HTML selon les JSON présents, `_next/` copié, `atlas-data.js` (`</script>` échappé), données en direct (`__live`) ; `writeAtlasData` : réécriture sans `__live` en fin de run ; erreurs sans `summary.json` ou sans visionneuse |

## Lancer les tests

```bash
npx vitest run tests/unit/src/report
```
