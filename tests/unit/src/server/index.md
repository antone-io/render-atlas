# Tests - tests/unit/src/server (2 fichiers, 29 tests)

Serveur de la galerie et lanceur `render-atlas ui` (`src/server/`).

| Fichier               | Tests | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `view-server.test.ts` | 17    | `resolveInside` (`../`, `%2e%2e`, dossier → `index.html`, `x` → `x.html`), `launcherPath` (`/` → page lanceur, `/pages/`, `_next` relatif, `atlas-data.js` refusé), `findLatestReport` ; vrai `startViewServer` sur le port 0 (`/atlas/summary.json`, page, `atlas-data.js` sans cache, 404, rapport null → 404, traversal refusé)                                                                                                                                      |
| `launcher.test.ts`    | 12    | `runRequestToFlags` (toutes les options, vides, types refusés), `commandLine` (apostrophes) ; vrai serveur sur le port 0 avec un faux `cli.js` : Host non local → 403, Origin d'un autre site → 403, sans JSON → 415, JSON invalide → 400, corps > 16 Ko → 413, option refusée par `captureOptions` → 400, `/api/launcher`, `/` et `/pages/`, run → log (stdout + stderr, `since`) → `done` et nouveau rapport sous `/atlas/`, `failed`, 409, stop → SIGINT → `stopped` |

## Lancer les tests

```bash
npx vitest run tests/unit/src/server
```
