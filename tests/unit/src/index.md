# Tests - tests/unit/src (21 fichiers, 166 tests)

Miroir de `src/` (CLI et API du paquet). Ouvrir le `index.md` de chaque sous-dossier.

## Sous-dossiers

- `adapters/` : routes Next.js (`next-app`, `next-intl`), auth (3 fichiers, 17 tests)
- `capture/` : options CLI, liste des captures, page, états, scénarios (11 fichiers, 99 tests)
- `config/` : chargement et valeurs par défaut (1 fichiers, 14 tests)
- `report/` : état d'une capture, pages HTML du rapport (2 fichiers, 9 tests)
- `server/` : serveur `render-atlas view` (1 fichiers, 13 tests)
- `utils/` : hôte local, taille PNG, slug (3 fichiers, 14 tests)

```bash
npx vitest run tests/unit/src
```
