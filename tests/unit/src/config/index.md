# Tests - tests/unit/src/config (2 fichiers, 29 tests)

Config de `src/config/`.

| Fichier               | Tests | Description                                                                                                                                                                                                                         |
| --------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load-config.test.ts` | 20    | `resolveConfig` (défauts dont `statesFrames: false`, `statesFrames` gardé, `baseUrl` absente ou invalide, slash final retiré, `outDir` relatif au fichier, `viewports` vide, `personas` : liste vide par défaut, champs libres gardés, liste, id kebab-case et id en double refusés, `mocks` mal formé refusé) ; `findConfigFile` (chemin donné, noms connus, absent) ; `sources` (défaut, `false`, valeurs refusées) |
| `screenshot.test.ts`  | 9     | `matchesRoutePattern` (route exacte, `/admin/*`, `/*`), `screenshotFor` (défauts, ordre des entrées, `hide` ajoutés), contrôles de la config (champ inconnu, mauvaise valeur, route fautive, `ignoreErrors`) |

## Lancer les tests

```bash
npx vitest run tests/unit/src/config
```
