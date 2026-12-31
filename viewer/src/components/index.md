# Composants de la galerie

Référence pour toute vue de `viewer/src`. Langage visuel : Coolify (`DESIGN.md`, Part 1), sous Apache 2.0.
Jetons : `src/styles/globals.css`. Thème sombre seul.

## Où mettre un composant

| Dossier                    | Contenu                                                                  | Règle                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `components/ui/`           | Primitives génériques : bouton, champ, carte, menu, badge                | Aucune logique métier, aucun import de `features/` ni de `@core/`                                       |
| `components/layout/`       | Coque de l'app, en-tête de page, barre d'outils, navigation              | Peut lire `libs/` (ex. `report-source`), pas une feature sauf `launcher/libs` déjà utilisé par AtlasNav |
| `components/capture-menu/` | Menu clic droit d'une capture, partagé par plusieurs vues                | Composant métier partagé                                                                                |
| `components/stale/`        | Images obsolètes : badge, « Refresh all », données du serveur            | Composant métier partagé. `StaleProvider` autour de la vue, puis `useStale()`                           |
| `components/state-icon/`   | Icône d'un état (repos, survol, case cochée) : menu, canevas, vue States | Composant métier partagé. Décorative : le nom de l'état reste écrit                                     |
| `components/debug/`        | Render Picker (`DevRenderPicker`)                                        | Dev seulement (`npm run viewer:dev`), jamais dans l'export statique                                     |
| `features/<x>/components/` | Morceaux d'une seule vue (carte de capture, ligne de scénario)           | Compose `ui/` et `layout/`                                                                              |

- Une feature n'importe jamais une autre feature. Un besoin commun monte dans `components/` ou `libs/`.
- Un composant sert à deux vues : il monte dans `ui/` (générique) ou `components/<nom>/` (métier).
- Un fichier par composant, kebab-case, export nommé. Pas de nouvel export par défaut.
- Import : chemin direct (`@/components/ui/button`) ou index (`@/components/ui`).
- Exceptions historiques en export par défaut : `Modal`, `Tooltip`, `ContextMenu`. L'index les ré-exporte en nommé.
- Textes visibles en anglais. Commentaires en français : le pourquoi.
- Liens entre vues : `<a href>`, jamais `next/link` (la galerie s'ouvre en `file://`).
- Types partagés des primitives (`BadgeTone`, `StatItem`) : `components/ui/types.ts`. Un fichier pur (`libs/`) importe ce `.ts`, jamais un `.tsx` (le typecheck racine refuse, TS6142).
- Outils partagés hors composants : `libs/` (`format.ts` : `formatDate` ; `menu.ts` : `FLOATING_PANEL_CLASS`, `MENU_PANEL_CLASS`). Imports relatifs dans un fichier testé par Vitest.

## Classes à utiliser

Ne pas coder un gris ou une couleur en dur. Utiliser ces jetons (classes Tailwind).

### Surfaces

| Classe                               | Valeur       | Usage                                                  |
| ------------------------------------ | ------------ | ------------------------------------------------------ |
| `bg-app`                             | #0a0a0a      | Fond de page et barre du haut                          |
| `bg-card-frame`                      | #0c0c0c      | Boîte extérieure d'une carte, d'une modale             |
| `bg-card`                            | #121212      | Puits d'une carte, corps de modale                     |
| `bg-panel`                           | #121212      | Tuile de grille, bande de chiffres, en-tête de tableau |
| `bg-raised`                          | gris 22 %    | Bulle d'aide, tuile survolée                           |
| `bg-menu`                            | gris 25 %    | Menus, listes, popovers (toujours opaques)             |
| `bg-hover`                           | gris 29 %    | Ligne de menu survolée                                 |
| `bg-control`                         | blanc 3 %    | Fond des champs                                        |
| `bg-log`                             | gris 16 %    | Journaux, blocs de code                                |
| `bg-white/4`, `bg-white/6`           | translucide  | Fond d'un contrôle dans une carte                      |
| `bg-base`, `bg-coolgray-100` à `500` | gris Coolify | Repris tels quels, pour compatibilité                  |

### Bords

| Classe                                           | Usage                                            |
| ------------------------------------------------ | ------------------------------------------------ |
| `border-hairline`                                | Bord des cartes, boutons, tuiles (blanc 8 %)     |
| `border-well-border`                             | Bord d'un puits (blanc 7 %)                      |
| `border-control-border`                          | Bord d'un champ                                  |
| `border-menu-border`                             | Bord d'un menu                                   |
| `border-divider`, `divide-divider`, `bg-divider` | Séparateurs                                      |
| `border-chrome-border`                           | Bord de la barre du haut et des barres collantes |

### Texte

| Classe           | Usage                                                                 |
| ---------------- | --------------------------------------------------------------------- |
| `text-fg`        | Texte principal, valeurs                                              |
| `text-fg-dim`    | Libellés, titres de carte, liens de nav                               |
| `text-fg-faint`  | Méta, aides, compteurs, placeholders                                  |
| `text-neutral-*` | Permis : la palette neutral de Tailwind est grise pure, comme Coolify |

### Accent et états

| Classe                                        | Usage                                                      |
| --------------------------------------------- | ---------------------------------------------------------- |
| `bg-brand`, `from-brand-hover to-brand-press` | Accent violet : bouton primaire, choix actif, focus        |
| `text-brand-light`                            | Texte et icône violets sur fond sombre (coche, lien actif) |
| `border-brand-border`                         | Bord d'une tuile active                                    |
| `text-success`, `bg-success`                  | OK                                                         |
| `text-warning`, `bg-warning`                  | Avertissement réel seulement (jamais comme accent)         |
| `text-error`, `bg-error`                      | Échec, action destructive                                  |
| `bg-success/10`, `ring-success/25`            | Teinte d'un badge (même règle pour chaque état)            |

### Tailles, rayons, ombres

| Classe                               | Valeur              | Usage                                              |
| ------------------------------------ | ------------------- | -------------------------------------------------- |
| `text-2xs`                           | 11 px               | Méta, libellés de section, descriptions de carte   |
| `text-xs`                            | 12 px               | Badges, extraits de code                           |
| `text-ui`                            | 13 px               | Nav, boutons, cellules, titres de carte (semibold) |
| `text-sm`                            | 14 px               | Champs, options de menu, titres d'état vide        |
| `text-2xl`                           | 24 px               | Titre de page                                      |
| `h-8`                                | 32 px               | Boutons, champs, filtres                           |
| `rounded-md`                         | 6 px                | Boutons, options de menu                           |
| `rounded-lg`                         | 8 px                | Champs, puits, tuiles                              |
| `rounded-menu`                       | 10 px               | Menus, popovers                                    |
| `rounded-xl`                         | 12 px               | Boîte de carte, modale                             |
| `shadow-depth`, `shadow-depth-hover` | tranche 2 / 3 px    | Bouton ou tuile en relief                          |
| `shadow-depth-brand`                 | tranche violette    | Bouton primaire, tuile active                      |
| `shadow-dropdown`                    | ombre légère        | Menus                                              |
| `shadow-modal`                       | ombre forte         | Modales                                            |
| `shadow-focus-ring`                  | anneau violet clair | Focus clavier (`focus-visible:`)                   |
| `ease-out`, `duration-[120ms]`       | courbe Coolify      | Couleur, bord, focus. Relief : 80 ms               |

### Espacements

- Entre deux sections ou cartes : `gap-6` (24 px) sur le parent, pas de marge.
- Marge intérieure d'une boîte de carte : `p-1.5`. D'un puits : `p-4`.
- Marges de page : `px-4 sm:px-6` (déjà dans `PageContainer`).
- Hauteur de la barre du haut : variable CSS `--header-height` (48 px). Barre collante : `top-(--header-height)`.
- Vue plein écran (Canvas) : `h-[calc(100dvh-var(--header-height))]`.

### Pièges (DESIGN.md P5)

- Pas de `overflow-hidden` sur une Card : les menus et bulles seraient coupés. Une Tile à image utilise `clip`.
- Surfaces flottantes (menu, bulle, modale) toujours opaques : `bg-menu`, `bg-raised`, `bg-card`.
  Panneau flottant sans liste (zoom, mini-carte) : `FLOATING_PANEL_CLASS` de `@/libs/menu`.
- Un fond translucide (`bg-white/4`) prend la couleur du dessous : il disparaît sur un menu.
- Un seul bouton `primary` par zone. Les autres sont `secondary`.
- Un état se montre avec `StatusBadge` (point + texte), pas dans une pastille.
- Couleurs Tailwind gardées exprès : `sky-*` et `orange-*` des Tag `blue` et `orange` (pas de jeton bleu ni orange chez Coolify), `bg-black/60` du voile de modale, `#1f1f1f` de la mini-carte (dessin sur `<canvas>`, pas de classe).
- Les classes Tailwind doivent être écrites en entier : pas de `` `bg-${tone}/10` ``. Utiliser une table.
- `cn()` (`@/libs/cn`) fusionne les classes et connaît les jetons ajoutés (`text-ui`, `shadow-depth`...).
  Tout nouveau jeton de taille de texte, d'ombre ou de rayon doit y être ajouté.

## Catalogue `components/ui/`

| Composant                  | Fichier                              | Rôle                                       | Props clés                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                   | `button.tsx`                         | Bouton ou lien (`href`)                    | `variant` (`primary`, `secondary`, `danger`, `ghost`, `subtle`, `menu`, `menu-danger`, `menu-warning` ; défaut `menu`), `size` (`xs` 20, `sm` 28, `md` 32, `lg` 40, `xl` 44, `auto` ; défaut `auto`), `icon`, `iconOnly`, `tooltip`, `active`, `radius`, `attached`, `fullWidth` |
| `IconButton`               | `icon-button.tsx`                    | Bouton icône seule, nom obligatoire        | `icon`, `label` (bulle + aria), `variant` (défaut `ghost`), `size` (défaut `md`), `showTooltip`                                                                                                                                                                                  |
| `CopyButton`               | `copy-button.tsx`                    | Copie un texte, coche 1,5 s                | `text`, `label`, `size`, `variant`                                                                                                                                                                                                                                               |
| `Input`, `Textarea`        | `input.tsx`                          | Champ texte                                | props natives + `invalid`. `INPUT_CLASS` : classes partagées                                                                                                                                                                                                                     |
| `SearchInput`              | `search-input.tsx`                   | Recherche de barre d'outils                | `value`, `onChange`, `placeholder`, `label`, `shortcut` (« / », défaut vrai), `clearOnEscape` (défaut vrai), `onKeyDown`, `trailing` (ex. « 3 / 12 »), `reserveTrailing` (garde la place du compteur vide), `className` (largeur)                                                |
| `Select`                   | `select.tsx`                         | Liste déroulante (Headless UI Listbox)     | `value`, `options` (`{ value, label }[]`), `onChange`, `label`, `disabled`, `className` (largeur)                                                                                                                                                                                |
| `Checkbox`                 | `checkbox.tsx`                       | Case à cocher avec libellé et aide         | `checked`, `onChange(checked)`, `label`, `hint`, `disabled`                                                                                                                                                                                                                      |
| `CheckGroup`               | `check-group.tsx`                    | Choix multiple en pastilles                | `label`, `options` (`string[]`), `selected`, `onToggle(value)`, `disabled`                                                                                                                                                                                                       |
| `Toggle`                   | `toggle.tsx`                         | Interrupteur `role="switch"`               | `checked`, `onChange(checked)`, `label`, `hint`, `disabled`                                                                                                                                                                                                                      |
| `Field`                    | `field.tsx`                          | Libellé + contrôle + aide ou erreur        | `label`, `htmlFor`, `hint`, `error`, `children`                                                                                                                                                                                                                                  |
| `SegmentedFilter`          | `segmented-filter.tsx`               | Choix unique en segments, avec compteurs   | `label`, `value`, `options` (`{ value, label, count? }[]`), `onChange`, `disabled`. Option à 0 désactivée ; sans `count`, pas de compteur                                                                                                                                        |
| `Tabs`                     | `tabs.tsx`                           | Onglets en pastilles (boutons ou liens)    | `items` (`{ value, label, icon?, href?, count? }[]`), `value`, `onChange`, `label`                                                                                                                                                                                               |
| `Badge`                    | `badge.tsx`                          | Pastille courte (compteur, libellé)        | `tone` (`BadgeTone` : `success`, `info`, `warning`, `neutral`, `danger`), `children`. `TONE_TEXT` : couleur de texte par ton                                                                                                                                                     |
| `StatusBadge`              | `status-badge.tsx`                   | État nu : point + texte 13 px              | `tone`, `pulse`, `children`                                                                                                                                                                                                                                                      |
| `StatusDot`                | `status-dot.tsx`                     | Point d'état de 6 px                       | `tone`, `pulse`                                                                                                                                                                                                                                                                  |
| `Tag`                      | `tag.tsx`                            | Étiquette, tuile d'icône                   | `variant` (`default`, `floating`, `yellow`, `green`, `blue`, `red`, `purple`, `orange`, `neutral`, `flat`), `size`, `iconOnly`, `chip`, `pill`                                                                                                                                   |
| `Kbd`                      | `kbd.tsx`                            | Touche de clavier                          | `children`                                                                                                                                                                                                                                                                       |
| `StatList`                 | `stat-list.tsx`                      | Chiffres clés d'un en-tête                 | `items` (`StatItem[]` : `{ label, value, tone?, dim? }`)                                                                                                                                                                                                                         |
| `Card`                     | `card.tsx`                           | Boîte + titre + puits                      | `title`, `description`, `actions`, `flush`, `well` (défaut vrai), `wellClassName`                                                                                                                                                                                                |
| `CardWell`                 | `card.tsx`                           | Puits seul                                 | `flush`, props de `div`                                                                                                                                                                                                                                                          |
| `Tile`                     | `card.tsx`                           | Tuile de grille sans puits                 | `interactive`, `clip` (coupe à l'arrondi, image bord à bord), `hover` (bord au survol + `group`), props de `div`                                                                                                                                                                 |
| `Callout`                  | `callout.tsx`                        | Encadré d'information                      | `tone` (`info`, `success`, `warning`, `danger`), `title`, `children`, `icon` (remplace l'icône du ton), `onDismiss`                                                                                                                                                              |
| `EmptyState`               | `empty-state.tsx`                    | État vide ou d'erreur centré               | `title`, `description`, `icon`, `action`, `tone` (`neutral`, `danger` = icône rouge), `size` (`sm`, `base`, `lg`), `framed` (`false` dans une Card)                                                                                                                              |
| `CodeBlock`                | `code-block.tsx`                     | Extrait de code avec copier                | `code`, `label`, `icon`, `copy`, `copyLabel`, `multiline`                                                                                                                                                                                                                        |
| `LogView`                  | `code-block.tsx`                     | Journal mono qui défile                    | `lines`, `toolbar`, `emptyText`, `follow` (suit la fin, s'arrête si l'on remonte), `className` (hauteur)                                                                                                                                                                         |
| `Spinner`                  | `spinner.tsx`                        | Chargement                                 | `className`, `label`                                                                                                                                                                                                                                                             |
| `Shimmer`                  | `shimmer.tsx`                        | Reflet sur une image en attente            | `className` (place : `inset-0`), `style` (`--shimmer-period`)                                                                                                                                                                                                                    |
| `Skeleton`                 | `spinner.tsx`                        | Bloc de remplacement                       | `className` (taille)                                                                                                                                                                                                                                                             |
| `Modal`                    | `modal.tsx` (défaut)                 | Modale Headless UI                         | `isOpen`, `onClose`, `title`, `variant` (`default`, `form` = carte Coolify), `maxWidth`, `headerActions`, `footer`, `onSubmit`, `scroll`, `customBody`                                                                                                                           |
| `ModalBody`, `ModalFooter` | `modal-body.tsx`, `modal-footer.tsx` | Puits et pied de modale                    | `scroll`, `flush` / `children`                                                                                                                                                                                                                                                   |
| `Tooltip`                  | `tooltip.tsx` (défaut)               | Bulle d'aide au survol et au focus         | `content`, `side` (`top`, `right`), `panel`                                                                                                                                                                                                                                      |
| `ContextMenu`              | `context-menu.tsx` (défaut)          | Menu à une position (clic droit, bouton ⋯) | `x`, `y`, `items` (`ContextMenuItem[]`, sous-menu avec `items`), `onClose`, `anchorRef`, `aria-label`                                                                                                                                                                            |

Exemples d'une ligne :

```tsx
<Button variant="primary" size="md" icon={<Play />} onClick={start}>Run capture</Button>
<Button variant="secondary" size="md" href={pagesHref} icon={<LayoutGrid />}>Open gallery</Button>
<IconButton icon={<X />} label="Close" onClick={onClose} />
<CopyButton text={command} label="Copy command" />
<Field label="Base URL" htmlFor="base-url" hint="Local host only" error={error}><Input id="base-url" invalid={!!error} /></Field>
<SearchInput value={query} onChange={setQuery} placeholder="Search routes" />
<SearchInput value={q} onChange={setQ} placeholder="Search captures" clearOnEscape={false} trailing={hits} reserveTrailing onKeyDown={(e) => e.key === "Enter" && step(e.shiftKey ? -1 : 1)} />
<Select label="Component" value={value} onChange={setValue} options={[{ value: "all", label: "All components" }, ...opts]} className="w-52" />
<Checkbox checked={states} onChange={setStates} label="Interaction states" hint="Adds --states" />
<Toggle checked={live} onChange={setLive} label="Live mode" />
<CheckGroup label="Locales" options={locales} selected={picked} onToggle={toggle} />
<SegmentedFilter label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "All", count: 12 }]} />
<SegmentedFilter label="Scale" value={scale} onChange={setScale} options={SCALES.map((s) => ({ value: s, label: `${s}x` }))} />
<Tabs label="Mode" value={mode} onChange={setMode} items={[{ value: "grid", label: "Grid" }, { value: "list", label: "List" }]} />
<Badge tone="warning">At limit</Badge>
<StatusBadge tone="success">OK</StatusBadge>
<StatList items={[{ label: "Captures", value: 42 }, { label: "Failed", value: 0, tone: "danger", dim: true }]} />
<Card title="Routes" description="12 pages" actions={<Badge tone="neutral">12</Badge>}>…</Card>
<Tile interactive onClick={open}>…</Tile>
<Tile clip hover>{/* image bord à bord, zoom au survol avec group-hover: */}</Tile>
<Callout tone="warning" title="Some captures hit the limit">Raise --max-states to see more.</Callout>
<Callout tone="info" icon={<ShieldBan />} title="Writes blocked">{urls}</Callout>
<EmptyState icon={<SearchX />} title="No capture matches these filters" description="Clear a filter to see more." />
<EmptyState icon={<Spinner />} title="Loading report…" size="lg" />
<EmptyState tone="danger" icon={<TriangleAlert />} title="Could not load the report" description={message} />
<CodeBlock label="Command" icon={<Terminal />} code={command} copyLabel="Copy command" />
<LogView lines={run.lines} toolbar={<span>Output</span>} />
<LogView lines={log} follow className="h-[28rem] max-h-none" emptyText="Waiting for output…" />
```

## Catalogue `components/layout/`

| Composant       | Fichier              | Rôle                                                             | Props clés                                                                                                                                  |
| --------------- | -------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppShell`      | `app-shell.tsx`      | Coque : fond, barre du haut, zone de vue pleine hauteur          | `header`, `children`. Posé une fois dans `app/layout.tsx`                                                                                   |
| `AtlasNav`      | `atlas-nav.tsx`      | Barre du haut : nom, liens de vue en tuiles, badge Live capture  | Aucune. Onglet masqué sans son JSON, Run en mode `ui` seulement, liens absolus en mode `ui` (`/pages/`), liens avec la version (`?report=`) |
| `VersionSelect` | `version-select.tsx` | Choix du rapport affiché, dans la barre du haut (`?report=<id>`) | `history` (`useReportHistory`), `view`, `hrefs`. Navigation vers la même vue, ou Pages sans états ou scénarios                              |
| `PageContainer` | `page-container.tsx` | `<main>` des vues de liste : 1600 px max, `gap-6`                | `children`, `className`                                                                                                                     |
| `PageHeader`    | `page-header.tsx`    | Titre 24 px, résumé, actions                                     | `title`, `eyebrow`, `icon`, `description`, `actions`                                                                                        |
| `Toolbar`       | `toolbar.tsx`        | Barre de filtres                                                 | `sticky` (collée sous la barre du haut), `label`, `children`                                                                                |
| `ToolbarSpacer` | `toolbar.tsx`        | Pousse la suite à droite                                         | Aucune                                                                                                                                      |

Gabarit d'une vue de liste :

```tsx
<PageContainer>
  <PageHeader icon={<Camera />} eyebrow="Render Atlas" title={<span className="font-mono">{baseUrl}</span>} description={date} actions={<StatList items={stats} />} />
  <Toolbar sticky label="Filters">
    <SegmentedFilter … />
    <ToolbarSpacer />
    <SearchInput … />
  </Toolbar>
  <Card title="/blog">…</Card>
</PageContainer>
```
