# Tests - tests/unit/src/sources (6 fichiers, 51 tests)

Code suivi de chaque page et images obsolètes (`src/sources/`).

| Fichier               | Tests | Description                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `imports.test.ts`     | 5     | `importsFrom`, `parseImports` (statique, dynamique, réexport, styles, `import type` ignoré), `parseLazyImports`                                                                                                                                                                                                                  |
| `route-files.test.ts` | 3     | `findRouteFiles` : page et layouts parents, groupes, segments dynamiques, route sans page                                                                                                                                                                                                                                        |
| `fingerprint.test.ts` | 10    | `createFingerprint` (import indirect, alias, cycle, textes de la langue, `.env*` jamais listé, `include`, pas d'app Next.js), `loaded` (`import()` jamais chargé, lu par le serveur, redirection), `findAppDir`, `toSourcesJson`                                                                                                 |
| `stale.test.ts`       | 15    | `staleReport` : fichier modifié, remis, supprimé, import indirect, layout parent (et sa cause), layout ajouté, contenu et non date, capture sans empreinte, projet déplacé ; fichiers partagés (règle ou texte utilisé par une seule page, règle globale, feuille importée, fichier illisible, ancien rapport, ordre des textes) |
| `css-parts.test.ts`   | 10    | `cssParts` (feuille illisible, commentaires, conditions, imports), `usedCss` (classes, règles globales, variables et animations, Tailwind, noms composés ou échappés, paquets)                                                                                                                                                   |
| `messages.test.ts`    | 8     | `isMessages`, `parseMessages`, `usedMessages` (groupe et clé, clés composées, clé calculée, choix entre deux clés, nom du fichier)                                                                                                                                                                                               |

## Lancer les tests

```bash
npx vitest run tests/unit/src/sources
```
