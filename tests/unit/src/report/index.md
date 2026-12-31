# Tests - tests/unit/src/report (7 fichiers, 36 tests)

Rapport de `src/report/` : état d'une capture, pages HTML, rapport sans `summary.json`.

| Fichier                  | Tests | Description                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `status.test.ts`         | 5     | `statusOf` : loading > failed > warn > redirect > ok                                                                                                                                                                                                                                                                                             |
| `read-report.test.ts`    | 6     | `readLiveData` (absent ou cassé → null), `readLiveJson` (résumé marqué `interrupted` hors capture en cours), scénario en cours arrêté, `recoverReport` (capture en cours refusée, capture tuée réparée, rapport fini intact)                                                                                                                     |
| `live-scenarios.test.ts` | 5     | `replaceScenario` (une image à la fois, scénario nouveau, étape ajoutée ou retirée, échec : anciennes images et cause), `endScenario` (scénario coupé)                                                                                                                                                                                           |
| `images.test.ts`         | 3     | `countImages` : pages, scénarios et états ; sans image (échec, étape sans capture, état sans changement) pas compté ; chaque fichier une fois                                                                                                                                                                                                    |
| `shown.test.ts`          | 7     | Variantes et scénarios montrés : `shownIn` (par page, sans les simples notes, pages avec, sans, ou pas su), `removeVariants` (pages choisies seulement, élément réduit à son repos retiré, contenu d'un menu retiré avec `open`), `removeShown` (une action annulable, fichier vide retiré, rien à retirer) ; une fenêtre est sa propre variante |
| `undo.test.ts`           | 6     | Annuler et refaire : aller-retour, date de `summary.json`, nouvelle action, action sans effet, `MAX_STEPS`, copie absente ou liste cassée                                                                                                                                                                                                        |
| `write-pages.test.ts`    | 4     | `writeReportPages` : pages HTML selon les JSON présents, `_next/` copié, `atlas-data.js` (`</script>` échappé), données en direct (`__live`) ; `writeAtlasData` : réécriture sans `__live` en fin de run ; erreurs sans `summary.json` ou sans visionneuse                                                                                       |

## Lancer les tests

```bash
npx vitest run tests/unit/src/report
```
