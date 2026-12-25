# Tests - tests/unit/viewer/libs (4 fichiers, 29 tests)

Outils partagés de la galerie (`viewer/src/libs/`).

| Fichier                   | Tests | Description                                                                                                                                                                                                                                                    |
| ------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `capture-context.test.ts` | 11    | Texte de « Copy context » (format Render Picker) : `formatCaptureContext` (page, état, scénario, ligne `Frame:`), dossier du rapport, chemin absolu en file://, `pageContext`, `scenarioContext`, `stateContext` (frame d'une iframe)                          |
| `format.test.ts`          | 3     | `formatDate` (vide, invalide gardé tel quel, date valide mise en forme)                                                                                                                                                                                        |
| `report-history.test.ts`  | 8     | Versions (`/api/reports`) : `isReportHistory`, `reportLabel` (nom, date, captures, live ou stopped), `versionOptions` (version affichée, rapport courant hors liste), `viewForReport` (repli sur Pages), `mergeHistory` (rapport de la page gardé hors direct) |
| `report-source.test.ts`   | 7     | URLs du rapport : `reportIdFrom` (`?report=`, valeurs dangereuses ignorées), `reportUrl` (`/atlas/`, `/reports/<id>/`, file://), `withReport` ; images gardées sur la version des données affichées |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/libs
```
