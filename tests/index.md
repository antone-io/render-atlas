# Tests

```
tests/
└── unit/     # Vitest : logique pure, Chromium réel pour quelques tests de capture
```

| Couche | Fichiers | Tests | Rôle                                        |
| ------ | -------- | ----- | ------------------------------------------- |
| Unit   | 24       | 195   | Options, routes, captures, rapport, galerie |

Le test de bout en bout se fait à la main : un petit site HTML local, `render-atlas`, puis la galerie en file://.

## Conventions de nommage

- Unit : `<nom-du-fichier-source>.test.ts`, dans le dossier miroir de la source

## Sous-dossiers

- `unit/` : voir `unit/index.md`
