# Tests - tests/unit/viewer (27 fichiers, 253 tests)

Miroir de `viewer/src/` (galerie Next.js). Seules les fonctions pures (`libs/`) sont testées ici.

## Sous-dossiers

- `features/canvas/` : disposition (toutes les vues dans un monde), zoom, captures montées, vignettes, mini-carte, recherche, persona jointe à la langue, capture gardée entre deux versions, sélection de plusieurs captures, touches annuler et refaire (7 fichiers, 91 tests)
- `features/gallery/` : vue Pages (liste des captures, filtres, compteurs de l'en-tête, filtre « Account ») (1 fichier, 16 tests)
- `features/launcher/` : lanceur `render-atlas ui` (formulaire et sa mémoire, commande équivalente, log du run, personas, nom, « Whole app ») (6 fichiers, 59 tests)
- `features/scenarios/` : erreurs d'étape, filtres, chiffres de l'en-tête, filtre « Account » (3 fichiers, 24 tests)
- `features/states/` : chiffres de l'en-tête (1 fichier, 2 tests)
- `libs/` : « Copy context », date, nombre d'images, URLs du rapport et choix de la version, place du sous-menu, titre des éléments, partagés par toutes les vues (9 fichiers, 61 tests)

```bash
npx vitest run tests/unit/viewer
```
