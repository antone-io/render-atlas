# Tests - tests/unit/src (31 fichiers, 284 tests)

Miroir de `src/` (CLI et API du paquet). Ouvrir le `index.md` de chaque sous-dossier.

## Sous-dossiers

- `adapters/` : routes Next.js (`next-app`, `next-intl`), auth, session `laravelTinker` (4 fichiers, 21 tests)
- `capture/` : options CLI, liste des captures, page, déroulé et personas, états, scénarios (15 fichiers, 158 tests)
- `config/` : chargement et valeurs par défaut, personas, réglages de capture (2 fichiers, 26 tests)
- `report/` : état d'une capture, pages HTML du rapport, capture tuée (3 fichiers, 14 tests)
- `server/` : serveur `render-atlas view` et lanceur `ui`, historique des rapports (3 fichiers, 50 tests)
- `utils/` : hôte local, taille PNG, slug, dossier du rapport (4 fichiers, 15 tests)

```bash
npx vitest run tests/unit/src
```
