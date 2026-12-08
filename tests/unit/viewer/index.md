# Tests - tests/unit/viewer (7 fichiers, 81 tests)

Miroir de `viewer/src/` (galerie Next.js). Seules les fonctions pures (`libs/`) sont testées ici.

## Sous-dossiers

- `features/canvas/` : disposition, zoom, mini-carte, recherche (2 fichiers, 32 tests)
- `features/launcher/` : lanceur `render-atlas ui` (formulaire, commande équivalente, log du run) (3 fichiers, 29 tests)
- `features/scenarios/` : erreurs d'étape (compte, liste courte, filtre « Errors ») (1 fichier, 9 tests)
- `libs/` : texte copié par « Copy context », partagé par toutes les vues (1 fichier, 11 tests)

```bash
npx vitest run tests/unit/viewer
```
