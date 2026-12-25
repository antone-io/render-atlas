# Tests - tests/unit/src/adapters (4 fichiers, 21 tests)

Adaptateurs de `src/adapters/` : routes Next.js, auth, session Laravel.

| Fichier             | Tests | Description                                                                                                                                                      |
| ------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.test.ts`      | 6     | `localStorageAuth` (valeur JSON ou texte), `cookieAuth` (hôte de `baseUrl` + domaines en plus, `httpOnly`, `expires`), `combineAuth` (cookies et storage réunis) |
| `laravel-tinker.test.ts` | 4 | `laravelTinker` avec un faux binaire `php` : `createPhp` en chaîne (comme avant), en fonction qui reçoit la persona (ou rien), erreur du PHP relayée, `php` en échec (code de sortie et stderr) |
| `next-app.test.ts`  | 3     | `scanAppRoutes` : `page.tsx` / `page.mdx`, racine `/`, groupes `(x)` retirés, `_private`, `@slot`, `(.)intercept` et `api/` ignorés                              |
| `next-intl.test.ts` | 8     | `parsePathnames` (chaîne simple, objet par langue, guillemets simples, clés hors route ignorées) ; `nextIntlRoutes` avec `appDir` (pages hors routing ajoutées)  |

## Lancer les tests

```bash
npx vitest run tests/unit/src/adapters
```
