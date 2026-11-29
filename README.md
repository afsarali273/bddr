<p align="center">
  <img src="docs/assets/readme/banner.png" alt="bddr: the BDD test runner that schedules your Gherkin" width="100%">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@bddr/cli"><img src="https://img.shields.io/npm/v/@bddr/cli?label=npm%20%40bddr%2Fcli&color=0E7C86" alt="npm version"></a>
  <a href="https://github.com/afsarali273/bddr/actions/workflows/ci.yml"><img src="https://github.com/afsarali273/bddr/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20.10-3C873A" alt="Node.js 20.10 or newer">
  <img src="https://img.shields.io/badge/TypeScript-first-3178C6" alt="TypeScript first">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://afsarali273.github.io/bddr/">Documentation</a> ·
  <a href="https://afsarali273.github.io/bddr/docs/getting-started.html">Getting started</a> ·
  <a href="#examples">Examples</a> ·
  <a href="extensions/vscode/README.md">VS Code extension</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

---

**bddr** ("BDD runner") is an open-source test framework that keeps the readability of Gherkin and adds what real suites
need: **groups, dependencies, locks, priorities, honest retries, projects and sharding**, all declared in your feature
files and scheduled on one plan. It runs Playwright, Selenium and API tests side by side, writes a rich HTML report,
and comes with a VS Code extension.

<p align="center">
  <img src="docs/assets/readme/demo-run.gif" alt="bddr run: four workers, four groups, every scenario passing" width="820">
</p>

## Why bddr

Large Cucumber suites keep hitting the same walls:

- scenarios that must run in a certain order, split into CI jobs and glued with scripts;
- one scenario needing data another one created, passed through globals or temp files;
- parallel runs colliding on one database;
- retries that turn tests green and quietly hide flakiness.

bddr solves these in the runner, and you say what you need where people read it: in the `.feature` file.
It brings together ideas that usually live in separate tools:

| Idea | Usually found in | In bddr |
| --- | --- | --- |
| Gherkin specs, Cucumber expressions, tag expressions | Cucumber, JBehave, Behave | ✅ |
| Groups, dependencies, priority, retry analyzer | TestNG | ✅ |
| Data from CSV, JSON, YAML and Excel; soft assertions | Karate, Gauge, Robot Framework | ✅ |
| Class steps, dependency injection, scenario context | Reqnroll / SpecFlow, Serenity/JS | ✅ |
| Scoped fixtures with clean-up | pytest, pytest-bdd | ✅ |
| Rerun failed, report merge, flaky detection, quarantine | Maven Surefire, pytest plugins | ✅ |
| Projects (one suite, many browsers), sharding | Playwright Test, playwright-bdd | ✅ |
| Living documentation | Gauge, Serenity | ✅ |
| HTTP steps with JSON matching, Allure reporter | Karate, Allure | 🔜 planned |

## Quick start

```bash
npm i -D @bddr/cli @bddr/runtime
```

**1. Write a feature**

```gherkin
# features/basket.feature
Feature: Shopping basket

  @smoke
  Scenario: Add a single product
    When I add 2 "apple"
    Then the basket has 2 items
```

**2. Write the steps**

```ts
// steps/basket.steps.ts
import { strict as assert } from 'node:assert';
import { Before, When, Then } from '@bddr/runtime';

Before((ctx) => ctx.state.set('basket', []));

When('I add {int} {string}', (ctx, qty: number, product: string) => {
  ctx.state.get<string[]>('basket').push(...Array(qty).fill(product));
});

Then('the basket has {int} items', (ctx, count: number) => {
  assert.equal(ctx.state.get<string[]>('basket').length, count);
});
```

**3. Configure and run**

```ts
// bddr.config.ts
import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  reporters: ['console', 'html:reports/report.html', 'junit:reports/junit.xml'],
});
```

```bash
npx bddr            # run everything
npx bddr plan       # see the schedule first; runs nothing
```

TypeScript works out of the box; no build step. The full walk-through is in
[Getting started](https://afsarali273.github.io/bddr/docs/getting-started.html).

## Features

### Orchestration in the feature file

Tags describe how scenarios relate; bddr builds one plan and schedules it across workers.

```gherkin
@id:login @group:setup
Scenario: Log in
  When I log in as "ann"                 # ctx.export('token', …)

@checkout @dependsOn:login
Scenario Outline: Buy <product>          # ctx.from('login').get('token')
  ...

@lock:payments-db @priority:-1
Scenario: Card payment
```

```ts
export default defineConfig({
  workers: 4,
  groups: {
    setup:    { mode: 'serial', priority: -10 },
    checkout: { mode: 'parallel', workers: 3, dependsOn: ['setup'], match: '@checkout' },
    payments: { mode: 'serial', dependsOn: ['setup'], locks: ['payments-db'] },
    reports:  { dependsOn: ['checkout', 'payments'], onDependencyFailure: 'run' },
  },
});
```

| | |
| --- | --- |
| **Groups**: serial, parallel, capped at N workers, dependent on other groups | ![Groups in one run](website/assets/img/features/01-groups-in-one-run.png) |
| **Dependencies** that pass data (`ctx.export` / `ctx.from`) and skip with a reason when they cannot run | ![Dependencies and data](website/assets/img/features/02-dependencies-and-data.png) |
| **Serial features**: `@serial` runs a journey in file order in one browser session | ![Serial journey](website/assets/img/features/03-serial-journey.png) |
| **Locks, `@exclusive` and `@priority`** protect shared resources without making the suite serial | ![Locks and priority](website/assets/img/features/04-locks-and-priority.png) |

`@requires:login.feature` waits for a whole feature file. `bddr plan` prints the schedule (also as JSON or a Mermaid
diagram) and stops on cycles or unknown dependencies before anything runs.

### Retries that tell the truth

```gherkin
@retry:2                # re-run until it passes; a pass after a retry is reported as flaky
Scenario: Pay through a flaky API

@quarantine             # known bug: runs and is reported, never fails the build
Scenario: Exact totals (BUG-123)

@timeout:2m             # time budget for the whole scenario
Scenario: Long import

Given the export job is done @retry:5 @delay:1s @backoff:2      # retry one step
Given I create user "user-{{i}}" @repeat:100 @concurrency:10      # repeat one step
```

![Retries, flaky and quarantine](website/assets/img/features/05-retries-flaky-quarantine.png)

Scenario, step and group retries; retry only on matching errors; `failOnFlaky`; soft assertions with `ctx.soft`;
`bddr history` ranks the flakiest and slowest scenarios across runs.

### Data-driven tests

```gherkin
@data:users.csv?role=admin
Scenario: <name> can log in
  When I log in as "<name>"
```

CSV, TSV, JSON, YAML and Excel, with filters, per-profile files and stable row ids such as `[users.csv#2]`.

### Browsers and APIs in one runner

```ts
import { playwright } from '@bddr/playwright';
import { axios } from '@bddr/axios';

export default defineConfig({
  plugins: [playwright(), axios({ baseURL: 'https://api.example.com' })],
  projects: [
    { name: 'chromium', use: { playwright: { browser: 'chromium' } } },
    { name: 'firefox',  use: { playwright: { browser: 'firefox' } } },
    { name: 'mobile',   use: { playwright: { device: 'Pixel 7' } } },
  ],
});
```

![UI and API in one scenario](website/assets/img/features/08-ui-and-api-in-one-scenario.png)

Plugins give steps ready-made fixtures (a page, a WebDriver session, an API client), and a browser starts only when a
step asks for one. **Projects** run the same suite once per configuration (`login@firefox`), selectable with
`--project` or built from parameters with `--matrix`. Selenium Grid and remote browsers are supported.

### Reports and living documentation

One self-contained HTML file with results, steps, logs, screenshots, flaky and slowest scenarios, a timeline of every
worker and group, and the dependency graph. JUnit, NDJSON, Cucumber JSON and Cucumber Messages are built in too.

![HTML report overview](website/assets/img/report-overview.png)

![Execution timeline](website/assets/img/report-timeline.png)

`bddr docs` turns your spec folders into a browsable living-documentation page, coloured by the last run.

### Built for CI

```bash
npx bddr run --shard 2/4 -f ndjson:reports/events-2.ndjson    # on each machine
npx bddr report reports/events-*.ndjson -f html:reports/report.html --save-history
npx bddr run --rerun-failed reports/events.ndjson             # only what did not pass
```

![Sharding in CI](website/assets/img/features/06-sharding-in-ci.png)

Shards keep linked scenarios together and balance by recorded durations. Exit codes: `0` passed, `1` failed, `2` usage
or configuration error, `130`/`143` interrupted, with a complete report even after Ctrl+C or a cancelled job.
A ready-made GitHub Actions workflow is in [`examples/ci`](examples/ci).

### VS Code extension

Run or debug any feature, scenario or outline row from the editor, browse projects in the Testing view, jump from a
step to its code, and stop at breakpoints in your glue. See [extensions/vscode](extensions/vscode/README.md).

![VS Code Testing view](website/assets/img/vscode/test-explorer.png)

## Examples

| Example | What it shows | Run it |
| --- | --- | --- |
| [`basic`](examples/basic) | Steps, hooks, outlines, class steps with dependency injection, `@data`, step repeat and retry | `npm run example` |
| [`orchestration`](examples/orchestration) | Groups, dependencies, locks, exports, logs with screenshots | `npm run example:orchestration` |
| [`resilience`](examples/resilience) | Scenario and group retry, flaky, quarantine, soft assertions, time budgets | `npm run example:resilience` |
| [`ci`](examples/ci) | Three shards merged into one report, run history, GitHub Actions workflow | `npm run example:ci` |
| [`playwright-showcase`](examples/playwright-showcase) | 125 real UI and API scenarios against public demo sites | `cd examples/playwright-showcase && npm i && npx bddr` |
| [`selenium-showcase`](examples/selenium-showcase) | The same idea with Selenium WebDriver | `cd examples/selenium-showcase && npm i && npx bddr` |
| [`playwright-projects`](examples/playwright-projects), [`selenium-projects`](examples/selenium-projects) | One suite on Chromium, Firefox and a phone | `npx bddr --project firefox` |
| [`*-offline`](examples) | Each plugin with no network | `npx bddr` |

The repository examples run after `npm install && npm run build` at the root.

## Packages

| Package | |
| --- | --- |
| [`@bddr/cli`](https://www.npmjs.com/package/@bddr/cli) | The `bddr` command, configuration, profiles |
| [`@bddr/runtime`](https://www.npmjs.com/package/@bddr/runtime) | Step and hook API, context, fixtures, executor |
| [`@bddr/core`](https://www.npmjs.com/package/@bddr/core) | Gherkin compiler, data loaders, planner, event schema |
| [`@bddr/reporters`](https://www.npmjs.com/package/@bddr/reporters) | Console, HTML, JUnit, NDJSON, Cucumber JSON and Messages, living docs |
| [`@bddr/playwright`](https://www.npmjs.com/package/@bddr/playwright) | Playwright fixtures, projects, traces and screenshots |
| [`@bddr/selenium`](https://www.npmjs.com/package/@bddr/selenium) | Selenium WebDriver fixtures, Grid and remote browsers |
| [`@bddr/axios`](https://www.npmjs.com/package/@bddr/axios) | API client fixture with a request log in the report |

## CLI at a glance

```
bddr [run] [paths...]   -t "@smoke and not @wip"  -p ci  -w 4  --pool process
bddr plan               # the schedule, as text, JSON or Mermaid; runs nothing
bddr validate           # static checks: undefined steps, plan errors
bddr list | steps --json | snippets
bddr run --shard 1/4 | --rerun-failed <events> | --project firefox | --matrix browser=chromium,webkit
bddr report <events...> # merge runs into HTML, JUnit and more
bddr docs               # living documentation
bddr history --top 10   # flakiest and slowest scenarios
```

Every config value can be overridden without editing files: `--set workers=8 --set groups.checkout.mode=serial`.
Full reference: [CLI](https://afsarali273.github.io/bddr/docs/reference-cli.html) ·
[Configuration](https://afsarali273.github.io/bddr/docs/reference-config.html) ·
[Runtime API](https://afsarali273.github.io/bddr/docs/reference-api.html).

## Tested like it matters

- **542** unit and CLI tests
- **42** language-neutral [conformance](conformance) contracts that every port must pass unchanged
- **119** end-to-end checks through the real CLI, including real browsers ([`feature-check`](feature-check))

See [docs/TESTING.md](docs/TESTING.md).

## Roadmap

TypeScript is released on npm. Next: plugin extension points, an HTTP step library, an Allure reporter, an MCP server
for AI assistants, then the **Java** (JUnit Platform) and **Python** ports, sharing the same configuration, event
stream and conformance suite. Details: [docs/STATUS.md](docs/STATUS.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing

Issues, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md); design notes are in
[docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) and [docs/DECISIONS.md](docs/DECISIONS.md).

## License

[MIT](LICENSE) © afsarali273
