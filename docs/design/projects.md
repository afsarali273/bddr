# Projects: run the same specs under several configurations

Status: accepted (ADR-029), being built 2026-11-28.

## Goal

Run the same scenarios several times in one `bddr run`, each time with a different configuration: Chromium and
Firefox, a desktop and a mobile device, staging and production, Selenium Grid browsers. This is what Playwright's
`projects` do. One run, one report, every scenario shown per project.

## Principle: the core knows projects, never browsers

The core (`@bddr/core`, `@bddr/runtime`, `@bddr/cli`) treats a project as a named variant of the run. It never reads
browser, device or URL settings. Each plugin reads its own part of the project's `use` object. A new plugin gets
projects for free, and the core stays independent of Playwright, Selenium, axios and anything that comes later.

## Config

```ts
export default defineConfig({
  plugins: [playwright({ screenshot: 'only-on-failure' }), selenium({ server: 'http://grid:4444' }), axios({ baseURL: prod })],
  projects: [
    { name: 'setup', features: 'features/setup/**' },
    { name: 'chromium', dependsOn: ['setup'], tags: '@ui', use: { playwright: { browser: 'chromium', context: { locale: 'de-DE' } } } },
    { name: 'mobile', dependsOn: ['setup'], tags: '@ui', use: { playwright: { device: 'Pixel 7' } } },
    { name: 'grid-firefox', tags: '@selenium', use: { selenium: { browser: 'firefox' } } },
    { name: 'staging-api', tags: '@api', params: { env: 'staging' }, use: { axios: { baseURL: staging } } },
  ],
});
```

| Field | Meaning |
| --- | --- |
| `name` | Required, unique. Letters, digits, `.`, `_`, `-`; starts with a letter or digit and is not only digits. |
| `tags` | Tag expression: which scenarios this project runs (on top of the run's own selection). |
| `features` | Glob(s), relative to the config: which spec files this project runs. |
| `params` | Merged into `ctx.params` for this project's scenarios. |
| `use` | Settings for plugins, one key per plugin name (`playwright`, `selenium`, `axios`, ...). The core passes it on untouched. |
| `dependsOn` | Other projects that must finish first. A failure there skips this project's scenarios (like a hard dependency). |

No `projects` in the config means no change at all: ids, events, reports and history stay exactly as before.

## What the core does

- **Copies.** Each selected scenario runs once per project that selects it. The copy's id is `<id>@<project>`
  (`checkout@firefox`, `login[2]@mobile`). Project names are never only digits, so the existing `@<line>` collision
  suffix is never confused with a project.
- **Dependencies stay inside the project.** `@dependsOn`, `@requires`, group `dependsOn` and serial features resolve
  to the copies in the same project; dependencies are pulled into that project as usual. `ctx.export`/`ctx.from`
  read the same project's copy.
- **Project dependencies.** Every scenario of a project waits (hard) for every scenario of the projects in its
  `dependsOn`. Selecting a project with `--project` pulls in the projects it depends on, unless `--no-deps`.
- **Project execution order.** `projectMode: 'serial'` is the default. Each project finishes its scenarios and group
  retries before the next starts. Config order applies, with prerequisites moved ahead of their dependents. Within
  a project, ready scenarios still share all `workers` slots. `projectMode: 'parallel'` gives ready scenarios from all
  projects access to the same pool. Serial batch order does not impose a dependency on an otherwise independent project.
- **Groups are per project.** Group `checkout` becomes `checkout@chromium` and `checkout@firefox` in the plan:
  `BeforeGroup`/`AfterGroup` run once per project, `ctx.groups.checkout` is the project's own store, hooks still
  match the plain name `checkout`.
- **Features and rules are per project.** `BeforeFeature`, `ctx.feature`, feature fixtures (a reused browser session)
  are separate for each project.
- **Locks and `@exclusive` are global.** A lock names a real resource (an account, a database), shared by all projects.
- **Run and worker scope are shared.** `BeforeAll`/`AfterAll` and `BeforeWorker`/`AfterWorker` run once.
- **Worker fixtures are per project.** A `worker`-scoped fixture (the browser) is created once per worker process
  *per project*, with that project's `ctx.params` and `ctx.project`. Chromium and Firefox never share a browser.
- **Context.** `ctx.project` is `{ name, use }` (undefined without projects); `ctx.scenario.project` is the name.

### Params precedence

Lowest to highest: config `params`, the project's `params`, CLI `-D`. `-D` is an explicit request, so it wins; when
it overrides a key that a project sets, bddr prints one warning per key.

## Plugins

A small runtime helper merges a plugin's project settings over its own options (plain objects are merged deeply):

```ts
import { projectOptions } from '@bddr/runtime';
const opts = projectOptions(ctx, 'playwright', pluginOptions); // pluginOptions + ctx.project.use.playwright
```

`@bddr/playwright`, `@bddr/selenium` and `@bddr/axios` call it in their fixtures. Because all three already read
`ctx.params` (`browser`, `device`, `baseURL`, `server`, `token`, `headed`), a project that only sets `params` works
with them too. The core warns when `use` has a key that matches no loaded plugin (a typo), without knowing what
any plugin does.

## CLI

```bash
bddr run                                  # every project
bddr run --project firefox --project mobile
bddr run --project 'pw-*'                 # glob
bddr run --matrix browser=chromium,firefox --matrix env=staging,prod   # projects from params, cross product
bddr run --set projects.firefox.params.env=uat
bddr run --set projectMode=parallel
```

- `--project` works with `run`, `list`, `plan`, `validate`; it combines with `--tags`, `--name`, paths, `--shard`.
- `--matrix key=v1,v2` (repeatable) replaces the config's projects for that run. Each combination is a project
  named by its values joined with `-` (`chromium-staging`), with those values as `params`.
- `--set projects.<name>.<path>=value` addresses a project by name.
- `bddr plan` lists projects, the project mode, and the serial batch order when applicable. `--explain checkout@firefox` works on copies.
- `--rerun-failed` and `bddr report` merging work on the project ids.
- `--shard` distributes the copies like any scenarios. Serial scheduling is local to each shard's run.

## Events and reports

Additive only (schema version unchanged): `project` on planned scenarios, `scenarioStarted`, `featureStarted`/`Finished`,
`groupStarted`/`Finished`, and `projects` (names) on `planReady`. Reports:

- HTML: a project filter and a project badge on every scenario; the overview counts per project.
- JUnit: one `testsuite` per feature and project (`Checkout [firefox]`).
- Console: `[firefox]` after the scenario name.
- History is kept per copy id, so flakiness is measured per project.

## Not in this change

- Per-project `workers`, `retry` or timeouts (use `--project` in separate CI jobs for now).
- Teardown projects (Playwright's `teardown`).
- Running one project's copy with a different step-definition set.

## Ports

`projects` is part of the config schema and the event schema, so the Java and Python ports implement the same rules.
A conformance feature covers copies, per-project dependencies and per-project groups.
