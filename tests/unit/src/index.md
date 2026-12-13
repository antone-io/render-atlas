# Tests - tests/unit/src (27 fichiers, 232 tests)

Miroir de `src/` (CLI et API du paquet). Ouvrir le `index.md` de chaque sous-dossier.

## Sous-dossiers

- `adapters/` : routes Next.js (`next-app`, `next-intl`), auth, session `laravelTinker` (4 fichiers, 20 tests)
- `capture/` : options CLI, liste des captures, page, déroulé et personas, états, scénarios (15 fichiers, 139 tests)
- `config/` : chargement et valeurs par défaut, personas (1 fichier, 17 tests)
- `report/` : état d'une capture, pages HTML du rapport (2 fichiers, 9 tests)
- `server/` : serveur `render-atlas view` et lanceur `ui` (2 fichiers, 33 tests)
- `utils/` : hôte local, taille PNG, slug (3 fichiers, 14 tests)

```bash
npx vitest run tests/unit/src
```
