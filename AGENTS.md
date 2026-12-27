# AGENTS.md

Instructions pour les agents IA (Claude Code, Codex, Cursor, etc.) qui travaillent sur ce dépôt.

## Rôle du dépôt

Paquet npm `@antone-io/render-atlas` : captures pleine page de toutes les routes d'une app locale
(Next.js d'abord), par langue et par écran, plus une galerie pour les parcourir.
Issu des scripts `screenshot-*.mjs` de RenderFlow.

## Règle absolue : jamais de commit sans permission

Ne jamais lancer `git commit`, `git push`, `npm version` ni `npm publish` sans demande claire.
Modifier, tester, builder : oui. En fin de tâche, proposer un message de commit court.

## Carte des dossiers

| Dossier                      | Contenu                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `src/config/`                | Types de la config (`types.ts`), chargement et valeurs par défaut                                                                    |
| `src/capture/`               | Options CLI, liste des captures (`jobs.ts`), navigateur, page, déroulé (`run.ts`), fichiers chargés (`modules.ts`), mocks (`mocks/`) |
| `src/report/`                | Contrat `summary.json` (`types.ts`), état d'une capture (`status.ts`)                                                                |
| `src/sources/`               | Code suivi de chaque page (`sources.json`), images obsolètes (`stale.ts`), partie utilisée d'un fichier partagé (`used.ts`)          |
| `src/server/`                | Serveur de la galerie : visionneuse + rapport sous `/atlas/`                                                                         |
| `src/adapters/`              | Routes (`next-app`, `next-intl`), session (`laravel-tinker`), `graphql`, `auth`                                                      |
| `src/utils/`                 | Petits outils : hôte local, taille PNG, slug, nom de dossier                                                                         |
| `src/cli.ts`, `src/index.ts` | Commande `render-atlas`, API publique                                                                                                |
| `viewer/`                    | Galerie Next.js, export statique copié dans `dist/viewer`                                                                            |
| `tests/`                     | Tests Vitest en miroir de `src/` et `viewer/src/`, un `index.md` par dossier (voir `tests/index.md`)                                 |

## Commandes

```bash
npm run typecheck   # src + viewer
npm run lint
npm test
npm run build       # dist/ + dist/viewer
npm run viewer:dev  # galerie en dev (port 4601), avec ATLAS_DEV_SERVER
```

## Règles

- **Contrat `summary.json`** (`src/report/types.ts`) : ajouter un champ est permis. Retirer ou renommer un champ change `version`, la visionneuse et le README.
- **Langue** : textes visibles (UI, CLI, README) en anglais. Commentaires de code en français : le pourquoi, pas le quoi.
- **Local seulement** : `baseUrl` et GraphQL sur un hôte local, serveur de galerie sur `127.0.0.1`. Ne pas affaiblir ces gardes.
- **Pas de secret** : la session reste en mémoire, jamais écrite ni affichée, révoquée à la fin. Aucun jeton dans le code, les exemples, les tests ou les rapports.
- **Code** : TypeScript strict, ESM, kebab-case, code simple. Pas de nouvelle dépendance sans besoin fort.
- **Tests** : un test va dans le dossier miroir de sa source (`src/capture/jobs.ts` → `tests/unit/src/capture/jobs.test.ts`). Mettre à jour le `index.md` du dossier (fichier, nombre de tests, ce qui est couvert).
- **API publique** : tout export de `src/index.ts` est documenté dans le `README.md`.

## Avant de terminer une tâche

```bash
npm run typecheck
npm run lint
npm test
```
