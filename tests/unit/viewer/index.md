# Tests - tests/unit/viewer (17 fichiers, 162 tests)

Miroir de `viewer/src/` (galerie Next.js). Seules les fonctions pures (`libs/`) sont testées ici.

## Sous-dossiers

- `features/canvas/` : disposition, zoom, mini-carte, recherche, filtres, persona jointe à la langue, vue gardée entre deux versions (4 fichiers, 43 tests)
- `features/gallery/` : vue Pages (liste des captures, filtres, compteurs de l'en-tête, filtre « Account ») (1 fichier, 14 tests)
- `features/launcher/` : lanceur `render-atlas ui` (formulaire et sa mémoire, commande équivalente, log du run, personas, nom, « Whole app ») (4 fichiers, 51 tests)
- `features/scenarios/` : erreurs d'étape, filtres, chiffres de l'en-tête, filtre « Account » (3 fichiers, 23 tests)
- `features/states/` : chiffres de l'en-tête (1 fichier, 2 tests)
- `libs/` : « Copy context », date, URLs du rapport et choix de la version, partagés par toutes les vues (4 fichiers, 29 tests)

```bash
npx vitest run tests/unit/viewer
```
