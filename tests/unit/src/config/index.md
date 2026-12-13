# Tests - tests/unit/src/config (1 fichier, 17 tests)

Config de `src/config/`.

| Fichier               | Tests | Description                                                                                                                                                                                                                         |
| --------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load-config.test.ts` | 17    | `resolveConfig` (défauts dont `statesFrames: false`, `statesFrames` gardé, `baseUrl` absente ou invalide, slash final retiré, `outDir` relatif au fichier, `viewports` vide, `personas` : liste vide par défaut, champs libres gardés, liste, id kebab-case et id en double refusés) ; `findConfigFile` (chemin donné, noms connus, absent) |

## Lancer les tests

```bash
npx vitest run tests/unit/src/config
```
