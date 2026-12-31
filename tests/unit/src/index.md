# Tests - tests/unit/src (47 fichiers, 439 tests)

Miroir de `src/` (CLI et API du paquet). Ouvrir le `index.md` de chaque sous-dossier.

## Sous-dossiers

- `adapters/` : routes Next.js (`next-app`, `next-intl`), auth, session `laravelTinker` (4 fichiers, 21 tests)
- `capture/` : options CLI, liste des captures, page, déroulé et personas, états, scénarios, réponses simulées, pages rafraîchies (21 fichiers, 227 tests)
- `config/` : chargement et valeurs par défaut, personas, réglages de capture, `mocks`, `sources` (2 fichiers, 29 tests)
- `report/` : état d'une capture, pages HTML du rapport, capture tuée, annuler et refaire, variantes montrées et retirées, nombre d'images, scénarios en direct (7 fichiers, 36 tests)
- `server/` : serveur `render-atlas view` et lanceur `ui`, historique des rapports, images obsolètes (3 fichiers, 60 tests)
- `sources/` : code suivi de chaque page, images obsolètes (6 fichiers, 51 tests)
- `utils/` : hôte local, taille PNG, slug, dossier du rapport (4 fichiers, 15 tests)

```bash
npx vitest run tests/unit/src
```
