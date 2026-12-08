# Tests - tests/unit/src/utils (3 fichiers, 14 tests)

Petits outils de `src/utils/`.

| Fichier             | Tests | Description                                                                                                |
| ------------------- | ----- | ---------------------------------------------------------------------------------------------------------- |
| `local-url.test.ts` | 6     | `isLocalHost` (localhost, 127.0.0.1, `*.localhost`, liste fournie), `assertLocalUrl` (hôte distant refusé) |
| `png-size.test.ts`  | 4     | `readPngSize` : en-tête PNG écrit à la main, faux PNG, fichier trop court, fichier absent                  |
| `slug.test.ts`      | 4     | `toSlug` : minuscules, accents retirés, tirets                                                             |

## Lancer les tests

```bash
npx vitest run tests/unit/src/utils
```
