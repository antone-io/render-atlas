# Tests unitaires (48 fichiers, 446 tests)

Tests rangés en miroir du code : `src/` → `tests/unit/src/`, `viewer/src/` → `tests/unit/viewer/`.
Ouvrir le `index.md` de chaque sous-dossier.

## Sous-dossiers

- `src/` : CLI et API du paquet (31 fichiers, 284 tests)
- `viewer/` : galerie Next.js (17 fichiers, 162 tests)

## Fichier racine

- `helpers.ts` : aides partagées (`makeConfig` avec le vrai `resolveConfig`, `makeTempDir`, `writeFile`)

## Règles

1. **Placer** un test dans le dossier miroir de son fichier source : `src/capture/jobs.ts` → `tests/unit/src/capture/jobs.test.ts`.
2. **Nommer** le fichier comme la source : `<nom>.test.ts`. Un module découpé garde son préfixe : `scenarios-guard.test.ts`.
3. **Mettre à jour** le `index.md` du dossier : une ligne par fichier, nombre de tests, ce qui est couvert.
4. **Lancer** seulement les tests du dossier touché pendant le travail, la suite complète avant une PR.

## Lancer les tests

```bash
npm test                                   # suite complète
npx vitest run tests/unit/src/capture      # un dossier
```
