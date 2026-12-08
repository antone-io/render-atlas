# Tests - tests/unit/src/config (1 fichiers, 14 tests)

Config de `src/config/`.

| Fichier               | Tests | Description                                                                                                                                                                                                                         |
| --------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load-config.test.ts` | 14    | `resolveConfig` (défauts dont `statesFrames: false`, `statesFrames` gardé, `baseUrl` absente ou invalide, slash final retiré, `outDir` relatif au fichier, `viewports` vide) ; `findConfigFile` (chemin donné, noms connus, absent) |

## Lancer les tests

```bash
npx vitest run tests/unit/src/config
```
