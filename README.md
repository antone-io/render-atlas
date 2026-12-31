# render-atlas

Full-page screenshots of **every route** of a local web app (Next.js first), in every locale and
screen size, with a gallery to browse them.

- Lists the routes for you: Next.js `app/` directory, or a next-intl routing file.
- Fills dynamic segments (`[slug]`, `[id]`, `[[...tab]]`) with real local data.
- Opens a local session before the run (for pages behind a login) and revokes it at the end.
- Waits for each page to be really done: no pending request, no visible skeleton or spinner.
- Writes a `summary.json` report (stable, versioned) and a static gallery in the report folder (`index.html`, `states.html`, `scenarios.html`, `canvas.html`), opened from disk with `file://`, no server needed.

```
[render-atlas] creating session…
[render-atlas] 84 captures, 4 workers → reports/screenshots/2026-12-05_2130
[1/84] ✓ fr desktop index (3.2 s)
[2/84] ! fr desktop projects/_slug_ (5.8 s) redirected to /login
…
[render-atlas] 81 ok, 1 failed, 0 loading, 4 skipped, 212 s
[render-atlas] session revoked
```

## Install

```bash
npm i -D @antone-io/render-atlas playwright
npx playwright install chromium
```

Node 22 or later. Playwright is a peer dependency (1.45 or later).

## Quick start

**1. `render-atlas.config.mjs`** at the root of your app:

```js
import { defineConfig, nextAppRoutes } from "@antone-io/render-atlas";

export default defineConfig({
  baseUrl: "http://localhost:3000",
  routes: nextAppRoutes("src/app"),
});
```

**2. Start your app** (`npm run dev`), then capture:

```bash
npx render-atlas
```

**3. Open the gallery:** at the start of the capture, the command serves the gallery on `http://127.0.0.1:4600/` and prints the `file://` links to `index.html`, `states.html`, `scenarios.html` and `canvas.html`. The gallery is live: new captures show each second, with a "Live capture" badge. After the capture, the server runs until Ctrl+C (`--no-serve`: no server). To open the gallery again:

```bash
npx render-atlas view
```

Every capture keeps its own directory: nothing is overwritten. See [Versions](#versions).

**You change the code of a page?** Its images get an "Outdated" badge. One click captures the page
again. See [Outdated images](#outdated-images).

**The whole app in one command** (every viewport, hover, focus, open menus, scenarios):

```bash
npx render-atlas --all --name "Before the redesign"
```

Add `reports/` to your `.gitignore`.

## CLI

```
render-atlas [capture] [options]     capture every route, write summary.json
render-atlas view [report-dir]       serve the gallery on 127.0.0.1 (latest report by default)
render-atlas report [report-dir]     write the gallery pages again (after a package update)
render-atlas refresh [report-dir] [page…]   capture again the pages whose code changed (or these pages)
                                              --variants hover,focus: add these states to the pages
render-atlas ui                      launcher page: pick options, run a capture, open its gallery
```

| Option                        | Command | Effect                                                                                                                                                                                                                                              |
| ----------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--only <text>\|<route>$[,…]` | capture | Routes or page paths containing `<text>`, or exactly `<route>` (with a trailing `$`). A pasted page URL captures that page and its child pages, with the values of the URL (`[slug]`); with a trailing `$`, the page alone. Comma: several filters. |
| `--all`                       | capture | The whole app: same as `--viewport all --states`, plus `--scenarios` when the config has some. An explicit flag wins. See [The whole app](#the-whole-app).                                                                                          |
| `--name <text>`               | capture | Name of this version, shown in the gallery and added to its directory (80 characters max). See [Versions](#versions).                                                                                                                               |
| `--locale <code>\|all`        | capture | Locales from the config. Default: the first one.                                                                                                                                                                                                    |
| `--viewport <name>\|all`      | capture | Viewports from the config. Default: `desktop`.                                                                                                                                                                                                      |
| `--workers <n>`               | capture | Parallel pages. Default: half the CPU cores, max 4.                                                                                                                                                                                                 |
| `--scale 1\|2\|3`             | capture | Device scale factor. Default: `2`.                                                                                                                                                                                                                  |
| `--persona <id>\|all`         | capture | Personas (test accounts) of the config, one session each. Comma list allowed. Default: the first persona, or none without `personas`. See [Personas](#personas).                                                                                    |
| `--config <file>`             | all     | Config file. Default: `render-atlas.config.mjs` (also `.js`, `.ts`, `.mts`).                                                                                                                                                                        |
| `--port <n>`                  | all     | Port of the gallery server. Default: `4600`, or the next free port if taken.                                                                                                                                                                        |
| `--no-serve`                  | capture | No live gallery server. The `file://` links stay live too.                                                                                                                                                                                          |
| `--help`                      | all     | Show the help.                                                                                                                                                                                                                                      |

`--locale`, `--viewport` and `--persona` also take a comma list (`--locale fr,en`).

Examples:

```bash
npx render-atlas --only '/settings' --locale all --viewport all
npx render-atlas --only '/$,/pricing$'          # the home page and /pricing only
npx render-atlas view reports/screenshots/2026-12-05_2130 --port 4700
```

Exit code: `1` when a page failed or a loader was still visible, `0` otherwise.
Failed pages (and empty pages, JS errors) are retried once with one worker, because `next dev`
compiles pages on demand and can time out under load. A capture stopped by Ctrl+C exits with `130`
(SIGTERM: `143`, closed terminal: `129`).

### The whole app

```bash
npx render-atlas --all                             # every viewport, states, scenarios
npx render-atlas --all --viewport mobile           # a flag wins: mobile only
npx render-atlas --all --locale all --persona all  # every language and every account too
```

`--all` keeps the default locale and persona: each one more multiplies the time of the run.
"Every viewport" means the `viewports` of the config. Without this field: desktop and mobile. For
a tablet too, list the three:

```js
viewports: {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 820, height: 1180 },
  mobile: { width: 390, height: 844 },
},
```

`--states` limits still apply: 40 new elements and 120 s per page (`--states-max`,
`--states-time`).

## Launcher (`render-atlas ui`)

```bash
npx render-atlas ui            # http://127.0.0.1:4600/
```

A page to run captures without the command line:

- `/`: pick the routes (`--only`), locales, viewports, accounts (`--persona`, when the config has
  `personas`), workers, scale, `--states` and its limits, `--scenarios`, a version name (`--name`). Start the capture, follow its log live, stop it, then open its gallery.
  The command under the options can be edited: type or paste a `render-atlas` command, the options
  follow, and Enter runs it. `--no-serve` and `--port` have no effect there.
- `/pages/`, `/states/`, `/scenarios/`, `/canvas/`: the gallery, served under `/atlas/`. During a
  run, they show the running capture and reload its data every second (new pages and
  screenshots appear live, "Live capture" in the header). Otherwise, the latest report,
  also when the capture ran in another terminal (reload the page to see it).
  The run panel links to the live gallery and canvas (new tab, the log keeps running).

Each run is `render-atlas capture … --no-serve` in a child process, one at a time. The options are
checked like CLI flags. Stop sends Ctrl+C to the capture (its pages are kept, the session
is revoked), then kills it after 10 s. Ctrl+C on `ui`, or closing its terminal, stops the running
capture first.

The page talks to a small JSON API (`/api/launcher`, `/api/run`, `/api/refresh`,
`/api/remove`, `/api/undo`, `/api/stop`). It answers
only requests for `127.0.0.1:<port>` or `localhost:<port>`. A `POST` must be JSON, from the
page itself (no other site can start a capture). Only `capture` and `refresh` can run, never a shell.

## Config reference

`render-atlas.config.mjs` exports a default object. `defineConfig` only adds types.
Relative paths start from the directory of the config file.

| Field              | Type                                                                                 | Default                                        | Effect                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `baseUrl`          | `string`                                                                             | required                                       | Address of the local app: `http://my-app.localhost`.                                                                               |
| `routes`           | `AtlasRoute[]` or `(ctx) => AtlasRoute[]`                                            | required                                       | Routes to capture, or an adapter (`nextAppRoutes`, `nextIntlRoutes`).                                                              |
| `allowedHosts`     | `string[]`                                                                           | `localhost`, `127.0.0.1`, `::1`, `*.localhost` | Hosts `baseUrl` may use. When set, replaces the default list.                                                                      |
| `outDir`           | `string`                                                                             | `reports/screenshots`                          | Report directory.                                                                                                                  |
| `locales`          | `string[]`                                                                           | one locale, `default`                          | Locales. The first one is the default locale.                                                                                      |
| `localePrefix`     | `"as-needed" \| "always" \| "never"`                                                 | `"as-needed"`                                  | Locale prefix in the URL, same rules as next-intl.                                                                                 |
| `viewports`        | `Record<string, { width, height }>`                                                  | `desktop` 1440×900, `mobile` 390×844           | Screen sizes.                                                                                                                      |
| `defaults`         | `{ locales?, viewports?, personas?, workers?, scale?, statesMax?, statesTime? }`     | none                                           | Values of the CLI options when the flag is missing. See [Screenshot settings](#screenshot-settings).                               |
| `screenshot`       | `ScreenshotSettings`                                                                 | see below                                      | Settings of every capture. See [Screenshot settings](#screenshot-settings).                                                        |
| `screenshotRoutes` | `Record<string, ScreenshotSettings>`                                                 | `{}`                                           | Settings of some routes, on top of `screenshot`.                                                                                   |
| `guestRoutes`      | `string[]`                                                                           | `[]`                                           | Routes opened without session (login, sign-up…).                                                                                   |
| `skipRoutes`       | `Record<string, string>`                                                             | `{}`                                           | Routes not captured, with the reason: `{ "/reset-password": "token required" }`.                                                   |
| `personas`         | `{ id, label?, ...any }[]`                                                           | none                                           | Test accounts: one session per persona, files under `<id>/`. See [Personas](#personas).                                            |
| `session`          | `{ create(persona?), revoke?(session) }`                                             | none                                           | Session created before the run (one per persona), revoked at the end (`laravelTinker`…).                                           |
| `data`             | `(session, persona?) => SampleData`                                                  | `{}`                                           | Local data read once per session, after it (slugs, ids).                                                                           |
| `segments`         | `(segment, { route, data, session, persona? }) => string[] \| { skip } \| undefined` | none                                           | Values of a dynamic segment, or the reason to skip the route.                                                                      |
| `auth`             | `(session, data, { baseUrl, persona? }) => { cookies?, localStorage? }`              | none                                           | Browser state set before each page with session.                                                                                   |
| `ignore`           | `string[]`                                                                           | `[]`                                           | Selectors hidden on every capture (dev tools, overlays).                                                                           |
| `loading`          | `string[]`                                                                           | `[]`                                           | Selectors of a visible loader (skeleton, spinner). The capture waits until none is visible. It also waits while `<main>` is empty. |
| `demoLoaders`      | `string[]`                                                                           | `[]`                                           | Route prefixes where loaders are shown on purpose (a styleguide), or where `<main>` stays empty: they do not block.                |
| `requests`         | `string[]`                                                                           | all fetch and XHR                              | URL parts of the requests to wait for: `["/graphql"]`.                                                                             |
| `ignoreErrors`     | `string[]`                                                                           | `[]`                                           | Parts of known error messages (JS, console, requests): no warning, no retry of the page.                                           |
| `mocks`            | `Record<string, Mocks>`                                                              | `{}`                                           | Fake API responses per canonical route. See [Mocked responses](#mocked-responses).                                                 |
| `statesFrames`     | `boolean`                                                                            | `false`                                        | `--states` also reads the content of visible iframes. Off: only the page and its overlays.                                         |
| `sources`          | `{ appDir?, include? } \| false`                                                     | `src/app`, else `app`                          | Code tracked to find the outdated images. See [Outdated images](#outdated-images).                                                 |

A route is `{ path, localized? }`: `path` is the canonical route with segments in brackets
(`/projects/[slug]`), `localized` gives the path per locale when it differs
(`{ fr: "/projets/[slug]" }`).

### Screenshot settings

```js
export default defineConfig({
  // …
  // Used when the flag is missing. A flag always wins: `--viewport mobile`.
  defaults: { locales: "all", viewports: ["desktop", "mobile"], workers: 2, scale: 1 },
  // Every capture.
  screenshot: { colorScheme: "dark", hide: [".chat-bubble"] },
  // Some routes only.
  screenshotRoutes: {
    "/": { scroll: true },
    "/admin/*": { timeoutMs: 60_000 },
    "/projects/[slug]/editor": { fullPage: false, waitFor: "canvas", delayMs: 500 },
  },
});
```

| Setting       | Type                | Default   | Effect                                                                                                         |
| ------------- | ------------------- | --------- | -------------------------------------------------------------------------------------------------------------- |
| `fullPage`    | `boolean`           | `true`    | The whole page, or only the part visible on the screen.                                                        |
| `colorScheme` | `"light" \| "dark"` | `"light"` | Value of `prefers-color-scheme`. An app that keeps its theme in a cookie or localStorage needs `auth` instead. |
| `waitFor`     | `string`            | none      | Selector that must be visible before the capture. Still missing at the end of `timeoutMs`: a warning.          |
| `scroll`      | `boolean`           | `false`   | Scrolls the window to the bottom first: lazy images, sections shown on scroll.                                 |
| `delayMs`     | `number`            | `0`       | Pause just before the capture, in ms.                                                                          |
| `timeoutMs`   | `number`            | `40000`   | Longest wait for a quiet page, then for `waitFor`, in ms.                                                      |
| `hide`        | `string[]`          | `[]`      | Selectors hidden on the page, added to `ignore`.                                                               |

Full-page captures also draw the sections in `content-visibility: auto`, which the browser leaves
empty off screen.

Keys of `screenshotRoutes` are canonical routes (`/projects/[slug]`), or `/admin/*` for a page and
all its child pages. Matching entries apply in order: the last one wins, `hide` lists add up.
An unknown field stops the run with a clear message. A key that matches no route gives a warning.

`defaults` takes `locales`, `viewports` and `personas` (a list or `"all"`), `workers`, `scale`,
`statesMax` and `statesTime` (seconds). The launcher (`render-atlas ui`) starts with the same values.

### Dynamic segments

`segments` gets the raw segment (`[slug]`, `[[...tab]]`) and returns:

- one value: one capture, file named after the segment (`projects/_slug_.png`), or after the page when `--only`
  names several pages of the route;
- several values: one capture per value, file named after the value (`settings/profile.png`);
- an empty string value removes the segment (optional catch-all without a tab);
- `{ skip: "reason" }` or `undefined`: the route goes to `skipped` in the report.

Two routes that give the same URL (aliases) are captured once.

## Adapters

All adapters are exported from `@antone-io/render-atlas`.

### `nextAppRoutes(appDir = "src/app")`

Every `page.*` of a Next.js `app/` directory. Route groups `(x)` leave the URL. Private folders
`_x`, slots `@x`, intercepted routes `(.)x` and `api/` are ignored. For an app with `[locale]`,
pass the `app/[locale]` directory.

### `nextIntlRoutes(routingFile = "src/i18n/routing.ts", { appDir? })`

Reads the `pathnames` block of a next-intl routing file **as text** (the file is not run).
With `appDir`, pages of that directory missing from `pathnames` are added, with the same URL in
every locale.

```js
routes: nextIntlRoutes("src/i18n/routing.ts", { appDir: "src/app/[locale]" }),
```

### `laravelTinker({ backDir, createPhp, revokePhp?, marker?, php? })`

Session adapter for a local Laravel back. Runs your PHP through `php artisan tinker` and reads the
JSON your code prints between two markers (default `@@ATLAS@@`). render-atlas knows nothing of
your models or tokens: the PHP is yours.

```js
session: laravelTinker({
  backDir: "../my-back",
  createPhp: `
    $u = App\\Models\\User::where('role', 'admin')->orderBy('id')->first();
    $token = $u->createToken('render-atlas', ['*'], now()->addHour());
    echo '@@ATLAS@@'.json_encode(['token' => $token->plainTextToken, 'id' => $token->accessToken->id]).'@@ATLAS@@';
  `,
  revokePhp: (session) =>
    `Laravel\\Sanctum\\PersonalAccessToken::find(${Number(session.id)})?->delete(); echo '@@ATLAS@@{"ok":true}@@ATLAS@@';`,
}),
```

Print `{"error":"…"}` to stop the run with a message. `runTinker(code, options)` is exported for
other calls.

`createPhp` can also be a function: it gets the current persona (or nothing without `personas`)
and returns the PHP. Escape what you put in the code (see [Personas](#personas)).

### `graphqlQuery(query, { url, token?, variables?, attempts?, allowRemote? })`

POSTs a GraphQL query, retries when the back is busy (3 attempts by default) and returns `data`.
Throws the first GraphQL error. Refuses a non-local `url` unless `allowRemote: true`.

```js
data: async (session) => {
  const { myProjects } = await graphqlQuery("{ myProjects { name } }", {
    url: "http://localhost:8000/graphql",
    token: session.token,
  });
  return { projectSlug: toSlug(myProjects[0].name) };
},
```

### `cookieAuth`, `localStorageAuth`, `combineAuth`

Builders for the `auth` field.

```js
auth: combineAuth(
  // Cookie on the host of baseUrl, plus the extra domains.
  cookieAuth({ name: "session", value: (session) => session.cookie, domains: ["localhost"] }),
  // JSON value in localStorage["auth"].
  localStorageAuth("auth", (session, data) => ({ user: data.user, token: session.token })),
),
```

`cookieAuth` options: `name`, `value(session, data)`, `domains?`, `expires?(session)` (Unix
seconds), `httpOnly?` (default `true`).

Also exported: `scanAppRoutes`, `parsePathnames`, `toSlug`, `statusOf`, `STATUS`, `pageId`, and the types
(`AtlasConfig`, `AtlasRoute`, `ScreenshotSettings`, `SourcesSettings`, `SourcesJson`, `CaptureDefaults`, `Summary`, `PageResult`…).

A real-world config (next-intl routes, Laravel session, GraphQL data, cookie + localStorage auth):

```js
import {
  combineAuth,
  cookieAuth,
  defineConfig,
  graphqlQuery,
  laravelTinker,
  localStorageAuth,
  nextIntlRoutes,
  toSlug,
} from "@antone-io/render-atlas";

export default defineConfig({
  baseUrl: "http://my-app.localhost",
  locales: ["fr", "en"],
  routes: nextIntlRoutes("src/i18n/routing.ts", { appDir: "src/app/[locale]" }),
  guestRoutes: ["/login", "/register"],
  skipRoutes: { "/reset-password": "reset token required" },
  // PHP of your app: creates a short-lived token and prints it as JSON between the markers.
  session: laravelTinker({
    backDir: "../my-app-back",
    createPhp: CREATE_PHP,
    revokePhp: (s) => revokePhp(s),
  }),
  data: async (session) => {
    const { myProjects } = await graphqlQuery("{ myProjects { name } }", {
      url: "http://localhost:8000/graphql",
      token: String(session?.token),
    });
    return { projectSlug: toSlug(myProjects[0]?.name ?? "") };
  },
  segments: (segment, { data }) => (segment === "[slug]" ? [String(data.projectSlug)] : undefined),
  auth: combineAuth(
    cookieAuth({ name: "token", value: (s) => String(s?.cookie) }),
    localStorageAuth("auth", (s) => ({ token: s?.token })),
  ),
  requests: ["/graphql"],
});
```

## Scenarios

`--scenarios` plays scripted interactions on each captured page (select mode, a modal, a context
menu) and captures the screen or a part of it after each step you choose. Scenarios come from the
config, per canonical route:

```js
// render-atlas.config.mjs
import { readFileSync } from "node:fs";
import { defineConfig, defineScenarios } from "@antone-io/render-atlas";

const SITES = defineScenarios([
  {
    name: "new-site", // kebab-case, prefix of the PNG files
    title: "New site modal: empty, then a validation error",
    steps: [
      { action: "click", target: { role: "button", name: { t: "common.new" } } },
      { action: "expect", target: { label: { t: "sites.url" } } },
      { action: "capture", name: "empty", target: { css: "[role=dialog]" }, height: 320 },
      { action: "fill", target: { label: { t: "sites.url" } }, value: "http://example.com" },
      {
        action: "press",
        target: { label: { t: "sites.url" } },
        key: "Enter",
        submit: "validation",
      },
      { action: "capture", name: "error", target: { css: "[role=dialog]" }, height: 320 },
    ],
  },
]);

export default defineConfig({
  // …
  scenarios: { "/sites": SITES },
  messages: (locale) => JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, "utf8")),
  allowWrites: ["RefreshToken", "/broadcasting/auth"],
});
```

| Config field  | Type                                 | Default | Effect                                                                                                         |
| ------------- | ------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------- |
| `scenarios`   | `Record<string, Scenario[]>`         | `{}`    | Scenarios per canonical route (`/projects/[slug]`).                                                            |
| `messages`    | `(locale) => object` (sync or async) | none    | App texts per locale, read once per locale. Resolves the `{ t: "a.b.c" }` texts.                               |
| `mocks`       | `Record<string, Mocks>`              | `{}`    | Fake API responses per route. A scenario takes its own `mocks` too. See [Mocked responses](#mocked-responses). |
| `allowWrites` | `string[]`                           | `[]`    | Writes let through. `/…`: part of the URL path. Other entries: GraphQL operation names.                        |

**Steps** (`action`):

| Action                | Fields                                                    | Effect                                                                                                                                                                                                     |
| --------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `click`, `rightclick` | `target`, `submit?`                                       | Click the target.                                                                                                                                                                                          |
| `hover`               | `target`                                                  | Move the pointer over the target.                                                                                                                                                                          |
| `fill`                | `target`, `value`                                         | Type a value in a field.                                                                                                                                                                                   |
| `press`               | `key`, `target?`, `submit?`                               | Press a key, in the target or on the page.                                                                                                                                                                 |
| `expect`              | `target`                                                  | Wait until the target is visible (5 s), else the step fails.                                                                                                                                               |
| `expectText`          | `text`, `target?`                                         | Check that the text is visible in the page, or in the target, else the step fails.                                                                                                                         |
| `expectUrl`           | `path`                                                    | Check the page path. A string is a concrete path (`/projects/acme`, not `/projects/[slug]`): the locale prefix is added, as for routes. A `RegExp` is tested on the real pathname, locale prefix included. |
| `goto`                | `path`                                                    | Open a local path (locale prefix added). Needs `navigate: true`.                                                                                                                                           |
| `wait`                | `ms`                                                      | Wait.                                                                                                                                                                                                      |
| `capture`             | `name`, `target?`, `keepPointer?`, `fullPage?`, `height?` | Capture the screen, or the area around the target (or a list of targets). `height`: fixed height in px, centred on the target. The pointer moves away first, unless `keepPointer`.                         |

**Targets**: exactly one of `role` (with an optional `name`), `testId`, `label`, `text`, `css`;
then `within` (a parent target), `nth` (index among the visible matches, default `0`) and
`optional` (a capture still runs without it). A text is a string (exact), a `RegExp`, or
`{ t: "key.path" }` read in `messages(locale)`.

**Run**: each scenario starts from a reloaded page. A failed step stops its scenario (the next steps
are `skipped`), then the next scenario starts. A step that leaves the page (navigation) fails,
unless the scenario has `navigate: true`.

**Multi-page scenarios**: with `navigate: true`, a click can open another page and `goto` is
allowed. The host stays local. Each scenario still starts from the page of its route, so a
scenario never depends on where the previous one ended.

```js
// in scenarios["/projects"]
{
  name: "open-project",
  title: "Project list, then a project page",
  navigate: true,
  steps: [
    { action: "click", target: { css: "[data-card=project]" } },
    { action: "expectUrl", path: /\/projects\/[^/]+$/ }, // dynamic segment: use a RegExp
    { action: "expectText", text: { t: "projects.overview" } },
    { action: "capture", name: "detail" },
    { action: "goto", path: "/projects" },
    { action: "expectUrl", path: "/projects" },
  ],
}
```

**Safety**: scenarios must never write data.

- `validateScenario` runs before a scenario plays, with the messages of the locale. An invalid
  scenario does not play: bad shape, missing translation key, or a **destructive label** (delete,
  remove, log out, archive, revoke, create, send, save, confirm, and the French words).
- At click time, the label of the element is checked again. A form submit (a submit button in a
  form, or Enter in a form) needs `submit: "validation"`: use it only for a client-side
  validation error.
- **Write guard**: during the scenarios, GraphQL mutations and every `POST`, `PUT`, `PATCH`,
  `DELETE` are blocked (GraphQL queries pass), except `allowWrites`. Blocked writes are listed per
  scenario.
- The write guard and the destructive label check stay on in `navigate: true` scenarios.

`validateScenario(scenario, messagesList?)` returns the list of problems (empty: valid);
`messagesList` holds the messages of each locale to check. `defineScenarios(list)` only adds types.

Output: PNG files in `scenarios/<locale>/<viewport>/<routeKey>/<scenario>-<capture>.png`, a
`scenarios` note per page in `summary.json` (`{ scenarios, ok, captures, blocked, ms }`), and
`scenarios.json` (type `ScenariosReport`), shown in the **Scenarios** tab of the gallery:

```ts
type ScenariosReport = { version: 1; scenarios: ScenarioRecord[] };

type ScenarioRecord = {
  route: string;
  routeKey: string;
  locale: string;
  viewport: string;
  url: string;
  name: string;
  title: string;
  status: "ok" | "failed";
  running?: true; // still playing: status is not final, some images can be the previous ones
  steps: ScenarioStepRecord[];
  blocked: string[]; // "mutation DeleteSite", "POST /api/sites"
  mocks?: string[]; // mocked responses the page received
  warnings?: string[]; // "mock never called: GetSite"
  error?: string; // invalid scenario, reload failed, stopped, or "Previous images kept: …" (refresh)
  ms?: number;
};

type ScenarioStepRecord = {
  action: string;
  label: string; // 'click button "common.select"'
  status: "ok" | "failed" | "skipped";
  name?: string; // capture name
  file?: string; // PNG path, relative to the report directory
  width?: number; // CSS size of the capture
  height?: number;
  reason?: string; // why the step failed
  url?: string; // pathname after the step, when it changed
  errors?: string[]; // JS errors, console errors, HTTP >= 400, GraphQL errors during the step
};
```

`errors` lists the problems seen during a step. A write blocked by the guard is not an error: it
goes to `blocked`.

Types exported for configs: `Scenario`, `ScenarioStep`, `ScenarioTarget`, `ScenarioText`,
`ScenariosReport`, `ScenarioRecord`, `ScenarioStepRecord`.

## Mocked responses

Some screens need data that your local database does not have: an invitation to accept, a transfer
to confirm, a page behind an e-mail token. `mocks` answers some API requests of the page with fake
data. The key is a GraphQL operation name, or a method and a path for REST:

```js
export default defineConfig({
  // …
  // Per canonical route: the page capture, its states and its scenarios.
  segments: (segment) => (segment === "[token]" ? ["demo-token"] : undefined),
  mocks: {
    "/invite/[token]": {
      // Function: gets the real response and the `data` of the config, returns the new body.
      GetInvitation: (real, { data }) => ({
        data: { invitation: { id: "1", email: data.user.email, team: { id: "1", name: "Acme" } } },
      }),
      // Fixed data: the real request is not sent.
      "GET /api/plan": { name: "agency" },
    },
  },
  scenarios: {
    "/projects": [
      {
        name: "invitation",
        title: "Invitation received",
        // Per scenario: set before the page reloads, removed at the end.
        mocks: {
          Notifications: (real) => {
            real.data.invitations.push({ id: "1", team: { id: "1", name: "Acme" } });
            return real;
          },
          AcceptInvitation: { data: { acceptInvitation: { id: "1" } } },
        },
        steps: [
          { action: "expectText", text: "Acme" },
          { action: "capture", name: "popup" },
        ],
      },
    ],
  },
});
```

| Point         | Detail                                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Key           | `GetInvitation`, or `GET /api/plan`: upper case method, exact path without query. A query string in the request is ignored         |
| Reply         | The whole JSON body, sent with HTTP 200. GraphQL: `{ data: … }`, or `{ errors: […] }` to show an error                             |
| Fixed data    | The real request is not sent. Works for reads and writes                                                                           |
| Function      | `(real, { data }) => body`, sync or async. The real request is sent to a local host only, without following a redirect. Reads only |
| Priority      | A scenario adds its mocks to the ones of its route, and wins on the same key                                                       |
| GraphQL batch | Only the operations without fixed data are sent, then the answers are put back in order                                            |
| Other origin  | CORS headers are set for the page, cookies included                                                                                |

Give every field the query asks for: with a missing field, Apollo (for example) can return no data.

**Mistakes are visible.** A badly shaped mock stops the run (`mocks`) or its scenario (`scenarios`)
with a clear message. A mock that is never called gives the warning `mock never called: <name>`, on
the page or on the scenario. If a function throws, or returns nothing, the request fails and a
warning says why: the real response is never used instead. The gallery shows a **Mocked** badge on
the captures that received fake data. The report holds the names of the mocks, not their data.

**Writes.** The write guard and the destructive label check do not change. A mutation with fixed
data is answered and never reaches the server. A function on a write is refused, even with
`allowWrites`, because it needs the real request.

**Limits**

- **Only the requests of the browser.** A page that reads its data on the server (React Server
  Components, `getServerSideProps`, `generateMetadata`, middleware) does not see the mocks. Use local
  data (a seeder) for it.
- GraphQL is read from JSON `POST` bodies with a `query` text: no GraphQL over `GET`, no persisted
  query without its text, no file upload, no WebSocket subscription. Requests of a service worker
  are not seen.
- A function sends the cookies of the API host, also those that `SameSite` keeps out of a
  cross-site request.

Types exported for configs: `Mocks`, `MockReply`, `MockContext`.

## Personas

`personas` captures every page with several accounts in one run: an admin, a free user, a paid
plan… Each persona gets its own session, created before its captures and revoked after them
(also on Ctrl+C). Personas run one after the other, in one browser and one report.

```js
const EMAIL = /^[a-z0-9@.-]+$/; // only safe characters go into the PHP code

export default defineConfig({
  // …
  personas: [
    { id: "admin", label: "First admin" },
    { id: "free", label: "Free plan", email: "free@app.test" },
    { id: "agency", label: "Agency plan", email: "agency@app.test" },
  ],
  session: laravelTinker({
    backDir: "../my-back",
    createPhp: (persona) => {
      if (!persona?.email) return ADMIN_PHP;
      if (!EMAIL.test(persona.email)) throw new Error(`bad e-mail for ${persona.id}`);
      return userPhp(persona.email); // your PHP: find the user, print a short-lived token
    },
    revokePhp,
  }),
  data: (session, persona) => loadData(session),
  auth: (session, data, { persona }) => ({ localStorage: [/* … */] }),
});
```

| Point          | Detail                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Persona        | `id` (kebab-case, unique, folder name), `label` (written in `summary.json`), any other field for your adapters |
| `--persona`    | `admin`, `admin,agency` or `all`. Default: the first persona                                                   |
| Adapters       | `session.create(persona)`, `data(session, persona)`, `segments(…, { persona })`, `auth(…, { persona })`        |
| Guest pages    | Captured with the first persona only (no session, same page for everyone)                                      |
| States         | An element type is captured once per persona (a plan can show other buttons)                                   |
| Files          | `<persona>/<locale>/<viewport>/<route>.png`, `states/<persona>/…`, `scenarios/<persona>/…`                     |
| JSON           | `persona` on each `PageResult`, `StatesItem`, `StatesPage` and `ScenarioRecord`                                |
| `summary.json` | `options.personas` (ids of the run) and `personas` (`{ id, label }`, in order)                                 |
| Gallery        | "Account" filter in Pages, States and Scenarios. Canvas: one line per account in each section (`fr · agency`)  |

Without `personas`, nothing changes: one session, no `persona` field, same paths.

## Output

```
reports/screenshots/
├── 2026-12-05_2130_before-the-redesign/   with --name
└── 2026-12-05_2130/
    ├── index.html        pages gallery (open with file://)
    ├── states.html       with --states
    ├── scenarios.html    with --scenarios
    ├── canvas.html       every capture on one zoomable board
    ├── atlas-data.js     the JSON files, loaded by the pages (file:// blocks fetch)
    ├── _next/            JS and CSS of the gallery
    ├── summary.json
    ├── sources.json      the code of each page (paths and hashes)
    ├── _refresh/         images of the refreshed pages, one directory per refresh
    ├── _undo/            JSON files before and after each action, to undo it
    ├── fr/
    │   ├── desktop/
    │   │   ├── index.png
    │   │   └── projects/_slug_.png
    │   └── mobile/…
    └── en/…
```

A directory is never reused: a second capture in the same minute goes to `2026-12-05_2130-2`.
`render-atlas refresh` updates the JSON files of a report, but its old images stay on the disk.

`summary.json` is the **public contract** of the package: the gallery reads it, and your own tools
can too. Adding a field is allowed; removing or renaming one bumps `version`.

```ts
type Summary = {
  version: 1;
  name?: string; // --name, as written
  interrupted?: boolean; // stopped before the end: partial results
  startedAt: string; // ISO date
  baseUrl: string;
  options: {
    locales;
    viewports;
    only;
    workers;
    states;
    statesMax?;
    statesTime?;
    scenarios;
    scale;
    personas?;
  };
  personas?: { id: string; label: string }[]; // with personas only
  durationMs: number;
  counts: { ok; failed; loading; skipped };
  results: PageResult[];
  skipped: { route: string; reason: string }[];
};

type PageResult = {
  route: string; // canonical route: /projects/[slug]
  routeKey: string; // file name without extension: projects/_slug_
  locale: string;
  viewport: string;
  url: string;
  persona?: string; // with personas only
  file: string | null; // PNG path, relative to the report directory
  capturedAt?: string; // ISO date of the image: a retried page writes the same file again
  width?: number | null; // CSS size of the capture
  height?: number | null;
  status?: number; // HTTP status
  finalUrl?: string;
  mocks?: string[]; // mocked responses the page received before the capture
  warnings?: string[]; // "redirected to /login", "empty page", "JS error: …"
  toggles?: boolean; // the page has a checkbox, a radio button or a switch, even hidden behind a mode; absent: not known
  loading?: boolean; // a loader was still visible, or <main> was still empty
  ok: boolean;
  error?: string;
  ms: number;
  refreshedAt?: string; // ISO date, page captured again by `render-atlas refresh`
};
```

`statusOf(result)` gives the status shown in the gallery: `loading` > `failed` > `warn` >
`redirect` > `ok`.

## Versions

Each capture is a version, kept in its own directory of `outDir`. Give it a name to find it later:

```bash
npx render-atlas --all --name "Before the redesign"
```

- **Open any version.** The gallery of `ui`, `view` and `capture` lists the versions and opens each
  one, in Pages, States, Scenarios and Canvas. The version is in the address:
  `/canvas/?report=2026-12-05_2130_before-the-redesign`.
- **`render-atlas view`** opens the latest version, `render-atlas view <report-dir>` another one.
  The list holds the reports next to it (same parent directory). No config file is needed with
  `<report-dir>`.
- **A stopped capture is kept.** Ctrl+C, a closed terminal or an error during the run: the pages
  already captured are written, with `interrupted: true` in `summary.json`. Nothing is written when
  no page was finished.
- **A killed capture is kept too** (`kill -9`, power cut): the gallery reads its `atlas-data.js`,
  one second old at most. `render-atlas report <report-dir>` writes its missing JSON files.
- **To delete a version**, delete its directory. render-atlas never deletes one.

The server gives the same data to your tools, read-only, on `127.0.0.1`:

| URL                      | Answer                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| `/api/reports`           | `{ version: 1, current, reports }`: every readable report, the latest first               |
| `/reports/<id>/<file>`   | A JSON or PNG file of this report. `<id>`: its directory name                             |
| `/atlas/<file>`          | The same for the current report (`current`)                                               |
| `/api/stale?report=<id>` | The pages whose code changed since their capture, with the files. Default: current report |

```ts
type ReportInfo = {
  id: string;
  name?: string;
  startedAt: string;
  captures: number; // pages with an image
  images?: number; // all images: pages, scenarios and states, each file once (same number as the canvas)
  viewports: string[];
  locales: string[];
  states: boolean;
  scenarios: boolean;
  interrupted?: boolean;
  live?: boolean; // being captured by this server
};
```

## Outdated images

An image is **outdated** when the code of its page changed since the capture. The canvas and the Pages
view then show an "Outdated" badge. Its tooltip names the changed files. The badge also shows while a capture
is running, on the pages already captured. Wait for the end, or stop the capture, to capture them again.

- **Capture one page again**: click the badge, or "Capture again" in the selection panel of the canvas.
- **Capture any page again**, outdated or not: right click its image, then "Capture again". It works in
  Pages, States, Scenarios and the canvas. The whole page is captured again, with its states and scenarios.
- **Capture a whole section or a group again**: right click the section in the [canvas](#canvas), or
  select several captures there.
- **Refresh all**: the button in the toolbar gives the number of images.
- **See only these images**: the "Outdated" filter.

A refresh uses the same locale, viewport, account, scale, states and scenarios as the first capture.
Each page enters the report as soon as it is captured: the light that sweeps its old image stops and the new image
shows, while the others wait. Each scenario step shows its new image as soon as it is taken. If a scenario
fails, or if you stop it halfway, all its previous images come back. Your site must be running. If a page fails, its previous image stays. The badge is a plain label with
`render-atlas view`, which starts no capture. There is no badge with `file://`.

The same from the command line:

```bash
npx render-atlas refresh                                   # latest report, every outdated page
npx render-atlas refresh reports/screenshots/2026-12-05_2130 fr/desktop/pricing
```

A page id is `[persona/]locale/viewport/routeKey` (`pageId(result)`). Exit code: `1` when a page kept its
previous image.

**What is tracked.** The page file, its layouts and templates, and every file they import: relative
paths, `tsconfig.json` aliases, styles, `import()`, the messages of the locale, the version of each
package. The content is compared, not the date: an uncommitted change counts, a file put back as it was
does not. A layout used by every page makes every page outdated: the tooltip of "Refresh all" shows
this cause.

**Code never loaded.** A closed popup, search box or panel loaded with `import()` or `next/dynamic` does not
count for a page that never opened it: render-atlas reads in the browser which files the page loaded, its
states and scenarios included. This needs `next dev --webpack`. With Turbopack, every `import()` counts.
A page that redirects to another page of the report tracks the code of both.

**Shared files.** Two kinds of file are used by every page, but not in full. Only the part that a page
uses counts for this page:

- **Style sheets (`.css`)**: the rules whose classes are in the code of the page, with the variables and
  the animations they read, and the Tailwind theme values and utilities. A rule without a class (`body`,
  `button`) counts for every page.
- **Messages of a locale** (`messages/en.json`, `messages/en/cart.json`): the keys written in the code,
  in full or as a namespace and a key. A computed key (`t(item.label)`) counts for its whole namespace.

When in doubt (unreadable file, Sass, name built in the code), more counts, not less.

`sources.json` holds the paths and the hashes of the files, never their content. `.env*` files are never read.

```js
sources: {
  appDir: "web/src/app", // default: src/app, else app
  include: ["content"], // files read without an import, tracked for every page
},
```

`sources: false` turns the tracking off.

**Limits.** Next.js App Router only. Not tracked: data of your API, images of `public/`, the
render-atlas config and its scenarios. A class name or a message key that only your API knows is not seen
in a shared file. A report made before this feature has no hash: its images are never called outdated, and
the canvas panel says "Unknown". A report made before the "Shared files" rule compares these files in
full, until its pages are captured again: the same goes for "Code never loaded". A shared component that
the page did load (a button, a header) still counts in full, even for a change that the image does not show.

## States

`--states` captures the interaction states of each element, after the full-page capture of each
page:

```bash
npx render-atlas --states                      # 40 new elements and 120 s per page at most
npx render-atlas --states --states-max 80 --states-time 300
```

- **Forced states, no click:** rest, hover, focus, pressed, forced with the Chrome DevTools
  protocol (`CSS.forcePseudoState`). Each capture shows the element alone, with an 8 px margin. A
  state that looks the same as rest is noted `same`, with no image.
- **Open states:** a real click, only on triggers with `aria-haspopup` or `aria-expanded="false"`.
  Never a submit button of a form, never a link to another page, never a label like delete,
  remove, revoke or sign out. Then Escape. The first item of the open menu is captured in hover,
  focus and pressed state, with the whole panel. If the page does not come back to its first
  state, it is reloaded.
- **Checked:** only when you ask for it (see [Variants of one page](#variants-of-one-page)). `--states`
  never changes a setting.
- **Pop-ups:** the windows opened by a button, also only when you ask for them (see
  [Pop-ups](#pop-ups)). Every button is clicked, so it takes longer.
- **Tooltips:** a real hover on elements with `aria-describedby`.
- **Content shown by JS:** a real hover on each element (repeated and pointer elements first). If
  nothing appears, a real click, only on safe elements: no field, toggle (`aria-pressed`,
  `aria-selected`, `aria-checked`), tab, option, link to another page, submit button or
  destructive label. New visible elements (a bubble, popover, menu or panel, with or without an
  ARIA role) are found by comparing the page before and after. The trigger is captured with them
  (`tooltip` on hover, `open` on click). Each new content is also an element of its own (label
  `<component> appeared`, once per type), and its controls get their forced states. Both carry
  `shownBy`. Then the pointer leaves and Escape is pressed. A page that does not come back (or a
  click that wrote `localStorage` or `sessionStorage`) is restored and reloaded. Writes stay
  blocked, as for scenarios.
- **Iframes:** their content is left out by default (often a third-party site). Elements of the
  page placed over an iframe (pins, bubbles) are captured. Set `statesFrames: true` to also
  capture the controls inside visible iframes (field `frame`).
- **One capture per element type**, per locale and viewport. The type is the component name
  (`componentAttribute`, `data-component` by default, set by render-picker), the classes that
  change the look (layout classes are left out), the role, the input type, the disabled or
  selected flag and the computed look. A type seen again on another page is only noted
  ("also on").
- Elements inside `ignore` selectors, `[aria-hidden=true]` and `[inert]` are left out.

The gallery shows a **States** tab: one row per element type, the states side by side, filters by
page, component, viewport and locale, and a viewer (arrow keys, Escape).

`states.json` is in the report directory, next to `summary.json` (type `StatesJson`, exported with
`StatesItem`, `StatesPage`, `StateShot`, `StateKey` and `STATE_KEYS`):

```ts
type StatesJson = {
  items: Array<{
    key: string; // component|classes|role|type|flags|look
    file: string; // base of the PNG names
    label: string; // "Button [menuitem] disabled"
    component: string;
    text: string; // visible text or accessible label
    locale: string;
    viewport: string;
    page: { route: string; routeKey: string; url: string };
    occurrences: number; // elements of this type on the page
    alsoOn: string[]; // other pages (routeKey) with this type
    states: Partial<
      Record<
        StateKey,
        { file?: string; width?: number; height?: number; same?: boolean; note?: string }
      >
    >;
    error?: string;
    frame?: string; // iframe of the element (statesFrames)
    reveal?: "hover" | "focus"; // hidden at rest, shown by a parent
    shownBy?: { trigger: string; text: string; action: "hover" | "click" }; // content shown by JS
    variants?: true; // captured for this page only (`refresh --variants`)
  }>;
  pages: Array<{
    route;
    routeKey;
    url;
    locale;
    viewport;
    found;
    captured;
    duplicates;
    truncated;
    ms;
  }>;
};
// StateKey: rest, hover, focus, active, checked, open, open-hover, open-focus, open-active, popup, tooltip
```

PNG files: `states/<locale>/<viewport>/<routeKey>/<file>-<state>.png`.

### Variants of one page

With `render-atlas ui`, right click a capture, then **Variants**: Hover, Focus, Active, Checked, Open menus, Pop-ups, Tooltips.
A checked box says that the report shows these images for this page (same locale, viewport and account).

- **Check** a variant: it is captured and added to the report, also when the report was made without
  `--states`. Each image shows in the canvas as soon as it is taken.
- **Uncheck** it: its images leave the report. They stay on the disk, and `Ctrl+Z` in the canvas brings them
  back (see [Undo and redo](#undo-and-redo)). An element left with its rest image only leaves too.
- **Capture all variants** and **Remove all variants** act on all of them at once.
- In the menu of a section, a dash in the box says that only some of its pages have the variant.

**Checked** takes the checkboxes, radio buttons and switches of the page after a real click, one per element
type. A box already checked is shown unchecked. Then the page is put back as it was. Writes to the server stay
blocked, so no real setting changes.

- The line is hidden only when the capture found none of these elements (`toggles: false` in `summary.json`).
  In a report made before this version, the answer is not known: the line shows.
- Boxes hidden behind a mode ("Select" above a list) count too. Render Atlas clicks the safe buttons of the page,
  12 at most, until one shows the boxes. It takes them, then reloads the page. A button with a destructive label
  is never clicked.
- When nothing can be checked, the log on the Run page says so.

A page with scenarios also has a checked **Scenarios** line: uncheck it to remove them. "Capture again" plays
them again. To add variants from the command line:

```bash
npx render-atlas refresh reports/screenshots/2026-12-05_2130 fr/desktop/pricing --variants hover,focus
```

`--variants` takes `hover`, `focus`, `active`, `checked`, `open` (menus and their first item), `popup`, `tooltip`, or `all`.

- The image of the page and the rest state of these elements are captured again too. The other states of the
  page, its scenarios and the other pages stay as they are.
- A type already captured on another page is captured here as well (field `variants: true`).
- An element with none of the chosen states (no tooltip, for example) is not added.
- "Capture again" uses the settings of the first capture. In a report made without `--states`, it leaves the
  variants as they are. With `--states`, it replaces the states of the page, and takes again the Checked and
  Pop-ups images the page already shows.

### Pop-ups

**Pop-ups** captures the windows (dialogs) that a button opens, also when nothing in the page announces them:

1. It clicks each visible button of the page, then looks for a new window: `[role=dialog]`,
   `[role=alertdialog]`, `[aria-modal=true]` or `dialog[open]`.
2. It captures the whole window, with the content that scrolls (4000 px high at most).
3. It closes the window with Escape, or with its close button. If the page is not back to its first state, it
   is reloaded.

The rows of a menu are tried too ("Actions", then "Invite"). The image is named after the button and the title
of the window. The same window opened by several buttons gives one image. A window already open when the page
loads is not a pop-up. A button that opens nothing gives no image.

What is never clicked: a destructive or leaving label (delete, remove, revoke, leave, sign out, with their
French words, or a trash icon), a submit button, a link, a download, a field, and everything inside the window
except its close button. **A window that confirms a deletion must be written as a [scenario](#scenarios).**

Nothing is saved:

- Writes to the server are blocked: GraphQL mutations, POST, PUT, PATCH, DELETE, `sendBeacon` and the WebSocket
  messages that are not a subscription or a heartbeat. The log lists what was blocked.
- A click never leaves the page with a new load, and never opens a tab.
- `localStorage`, `sessionStorage` and the setting cookies are put back after each click.

`--states-max` and `--states-time` limit the pop-ups of a page too (40 windows and 120 s, on top of the other
variants). Count 15 s to 2 min per page: a button that opens another page costs a reload. This is why `--states`
and `--all` leave the pop-ups out. Buttons inside iframes are not tried.

## Canvas

The gallery has a **Canvas** tab (`canvas.html`): every capture of the report in one infinite,
zoomable world, like a Figma page. All accounts, locales and viewports are there at once. The only
filter is "Outdated" (see [Outdated images](#outdated-images)).

- **Areas**: routes that share their first segment are together (`/projects`), single routes are in
  "Other pages".
- **Sections**: one per route. The full pages are on top, in a grid: one line per locale (and
  account), one column per viewport.
- **Below the pages**: the scenarios, then the interaction states, one band per view (`mobile · fr`).
  Small elements are shown at 200 %. Without `states.json` or `scenarios.json`, there are pages only.

From far away, small captures are plain shapes: the images load when you zoom in. Search takes
several words, in any order: `projects mobile fr`.

Reload the page: the canvas comes back at the same place, with the same zoom and filter. The view also
stays in place while pages are captured again.

| Action                          | Effect                                                   |
| ------------------------------- | -------------------------------------------------------- |
| Drag, Space + drag, wheel       | Pan                                                      |
| Ctrl + wheel, pinch             | Zoom around the pointer                                  |
| `+`, `-`                        | Zoom in, zoom out                                        |
| `Shift+1`, `Shift+0`, `Shift+2` | Fit all, zoom to 100 %, fit the selection                |
| Click                           | Select a capture; click it again to clear the selection  |
| Shift + click, Ctrl + click     | Add a capture to the selection, or remove it             |
| Checkbox of a hovered capture   | The same, without the keyboard                           |
| Shift + drag                    | Add every capture the frame touches                      |
| Right click on a capture        | Open its menu (below)                                    |
| Right click on a section        | Open the menu of the whole section (below)               |
| `Ctrl+Z`                        | Undo the last capture or removal                         |
| `Ctrl+Y`, `Ctrl+Shift+Z`        | Redo it                                                  |
| Double click                    | Fit the capture                                          |
| `/`, Enter, Shift+Enter         | Search captures, next match, previous match              |
| `Esc`                           | Close the menu, cancel the frame, or clear the selection |
| Minimap (bottom right)          | Click or drag to move the view                           |

With two captures or more, the panel shows their number and acts on all of them: **Copy context** (one
block per capture), **Copy paths** (one path per line), **Capture N pages again** (with
`render-atlas ui`, each page once), **Fit** and **Clear selection**. The checkbox needs a capture at
least 40 px wide on the screen: zoom in, or use Shift + click.

The menu of a section opens on its background or its title. **Copy context** copies one block per page.
**Open in browser** is there when all its pages have the same address.
With `render-atlas ui`, **Capture section again** redoes every page of the route shown there: all
locales, viewports and accounts. **Variants** adds or removes interaction states of the same pages. With the "Outdated" filter on, the section has only its
outdated pages.

### Undo and redo

With `render-atlas ui`, `Ctrl+Z` undoes the last change of the report: pages captured again, variants added or
removed, scenarios removed. `Ctrl+Y` redoes it. The two buttons in the zoom bar do the same, and their tooltip
names the action. On a Mac, `Cmd` works too.

- The last 20 actions of each report are kept, also after a reload. A new action clears the redo list.
- Nothing is deleted from the disk: only the JSON files of the report change.
- While this report is being captured, wait for the end, or stop the capture.

### Capture menu

The capture menu has **Copy context**, **Copy image path**, **Open image**, **Open in browser** (the page of
your site, in a new tab) and, with `render-atlas ui`,
**Capture again** (see [Outdated images](#outdated-images)) and **Variants**
(see [Variants of one page](#variants-of-one-page)). Copy context writes
the same text format as Render Picker (`[renderAtlas]`, then one `Key: value` line per known field),
ready to paste to an agent. `File:` (absolute path) is there only when the page is opened with
`file://`:

```text
[renderAtlas]
Page: /comments
URL: http://app.localhost/annotations
Locale: fr
Viewport: desktop
Capture: Interaction state · Rest
Image: states/fr/desktop/comments/button-3171c5-rest.png
File: /path/to/report/states/fr/desktop/comments/button-3171c5-rest.png
Label: button
Text: Account menu
React: button
```

Sizes: pages use `width` and `height` from `summary.json`. States and scenario captures use
`width` and `height` (CSS pixels) when their JSON entry has them; otherwise the canvas reads the
image size when it loads (natural size divided by `options.scale`) and lays the world out again.

## Safety

The run opens a real session on your app, often an admin one. So:

- **Local hosts only.** `baseUrl` must be `localhost`, `127.0.0.1`, `::1` or `*.localhost`
  (or a host of `allowedHosts`). `graphqlQuery` refuses a remote URL by default.
- **The session is never written or printed.** It stays in memory. Tinker output is never shown
  (it holds the token). The report holds no cookie and no token.
- **The session is revoked at the end**, also on Ctrl+C, `kill` or a closed terminal. A second
  Ctrl+C does not cut the revoke. If your own `session.revoke` starts a command, start it with
  `detached: true`: the terminal sends Ctrl+C to it too. With personas, each session is revoked
  before the next one is created, and Ctrl+C revokes the current one. If the revoke fails, the token expires on
  its own: give it a short life (1 h).
- **The gallery server listens on `127.0.0.1` only**, and serves nothing outside the viewer and the
  reports (links that leave a report are refused). The API, `/atlas/` and `/reports/` refuse other hosts and other sites.
- **A mocked write never reaches the server**, and a mock function never sends a write
  (see [Mocked responses](#mocked-responses)).
- Keep secrets out of the config file: read them from `process.env`.

## Roadmap

- Diff between two reports (what changed since the last run).

## Development

```bash
npm run build        # tsup (dist/) + viewer (dist/viewer)
npm run dev          # tsup --watch
npm run typecheck    # src + viewer
npm run lint
npm run format
npm test             # vitest
```

The gallery is a Next.js app in `viewer/`, exported as static files and copied to `dist/viewer`
(`npm run viewer:build`). To work on it with hot reload, serve a report, then point the dev viewer
at that server:

```bash
npx render-atlas view                                    # report on http://127.0.0.1:4600
ATLAS_DEV_SERVER=http://127.0.0.1:4600 npm run viewer:dev  # viewer on http://localhost:4601, with Render Picker (Shift Shift)
```

## License

MIT
