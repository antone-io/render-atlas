# Tests - tests/unit/viewer (14 fichiers, 135 tests)

Miroir de `viewer/src/` (galerie Next.js). Seules les fonctions pures (`libs/`) sont testées ici.

## Sous-dossiers

- `features/canvas/` : disposition, zoom, mini-carte, recherche, filtres, persona jointe à la langue (3 fichiers, 38 tests)
- `features/gallery/` : vue Pages (liste des captures, filtres, compteurs de l'en-tête, filtre « Account ») (1 fichier, 14 tests)
- `features/launcher/` : lanceur `render-atlas ui` (formulaire et sa mémoire, commande équivalente, log du run, personas) (4 fichiers, 44 tests)
- `features/scenarios/` : erreurs d'étape, filtres, chiffres de l'en-tête, filtre « Account » (3 fichiers, 23 tests)
- `features/states/` : chiffres de l'en-tête (1 fichier, 2 tests)
- `libs/` : « Copy context » et date du rapport, partagés par toutes les vues (2 fichiers, 14 tests)

```bash
npx vitest run tests/unit/viewer
```
