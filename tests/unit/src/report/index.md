# Tests - tests/unit/src/report (5 fichiers, 27 tests)

Rapport de `src/report/` : état d'une capture, pages HTML, rapport sans `summary.json`.

| Fichier               | Tests | Description                                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `status.test.ts`      | 5     | `statusOf` : loading > failed > warn > redirect > ok                                                                                                                                                                                                                                                                                             |
| `read-report.test.ts` | 5     | `readLiveData` (absent ou cassé → null), `readLiveJson` (résumé marqué `interrupted` hors capture en cours), `recoverReport` (capture en cours refusée, capture tuée réparée, rapport fini intact)                                                                                                                                               |
| `shown.test.ts`       | 7     | Variantes et scénarios montrés : `shownIn` (par page, sans les simples notes, pages avec, sans, ou pas su), `removeVariants` (pages choisies seulement, élément réduit à son repos retiré, contenu d'un menu retiré avec `open`), `removeShown` (une action annulable, fichier vide retiré, rien à retirer) ; une fenêtre est sa propre variante |
| `undo.test.ts`        | 6     | Annuler et refaire : aller-retour, date de `summary.json`, nouvelle action, action sans effet, `MAX_STEPS`, copie absente ou liste cassée                                                                                                                                                                                                        |
| `write-pages.test.ts` | 4     | `writeReportPages` : pages HTML selon les JSON présents, `_next/` copié, `atlas-data.js` (`</script>` échappé), données en direct (`__live`) ; `writeAtlasData` : réécriture sans `__live` en fin de run ; erreurs sans `summary.json` ou sans visionneuse                                                                                       |

## Lancer les tests

```bash
npx vitest run tests/unit/src/report
```
