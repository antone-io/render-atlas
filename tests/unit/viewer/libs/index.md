# Tests - tests/unit/viewer/libs (9 fichiers, 55 tests)

Outils partagés de la galerie (`viewer/src/libs/`).

| Fichier                   | Tests | Description                                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `anchor.test.ts`          | 4     | Message « Copied » et menu accrochés à l'image : `anchorTo` (déplacement, zoom, hors de la zone visible, image retirée), `hasMoved`, `elementBox`                                                                                                                                                                                 |
| `capture-context.test.ts` | 13    | Texte de « Copy context » (format Render Picker) : `formatCaptureContext` (page, état, scénario, ligne `Frame:`), `formatCaptureContexts` (section), dossier du rapport, chemin absolu en file://, `pageContext`, `scenarioContext`, `stateContext` (frame d'une iframe), ligne `Mocked responses:` et avertissements du scénario |
| `element-label.test.ts`   | 3     | Titre d'un élément capturé : `elementTitle` (nom, puis texte, type et drapeaux, rôle répété retiré, libellé libre gardé)                                                                                                                                                                                                          |
| `format.test.ts`          | 3     | `formatDate` (vide, invalide gardé tel quel, date valide mise en forme)                                                                                                                                                                                                                                                           |
| `menu.test.ts`            | 3     | `submenuPosition` : à droite, à gauche sans place, toujours dans la fenêtre                                                                                                                                                                                                                                                       |
| `report-history.test.ts`  | 8     | Versions (`/api/reports`) : `isReportHistory`, `reportParts` (date, nom, captures, live ou stopped), `versionOptions` (version affichée, rapport courant hors liste), `viewForReport` (repli sur Pages), `mergeHistory` (rapport de la page gardé hors direct)                                                                    |
| `report-source.test.ts`   | 10    | URLs du rapport : `reportIdFrom` (`?report=`, valeurs dangereuses ignorées), `reportUrl` (`/atlas/`, `/reports/<id>/`, file://), `withReport` ; images gardées sur la version des données affichées ; `displayedReport` ; `shotUrl` (image refaite dans le même fichier : autre adresse)                                          |
| `shown.test.ts`           | 4     | Cases du menu : `shownMark` (cochée, en partie, vide), `pagesFor` (« Checked » : toutes sauf les pages sans case), `markLabel` (« 1 of 3 pages »)                                                                                                                                                                                 |
| `stale.test.ts`           | 7     | Textes des images obsolètes : fichiers changés, « and N more », causes, état inconnu ; pages qui attendent encore leur image ; `isFresh` (image déjà refaite)                                                                                                                                                                     |

## Lancer les tests

```bash
npx vitest run tests/unit/viewer/libs
```
