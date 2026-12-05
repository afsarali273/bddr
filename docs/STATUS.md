# bddr: status overview (done so far and what remains)

_Last updated: 2026-11-29 (VS Code extension preview)._

This is the one-page answer to "what does bddr do today, and what is left?". It is a summary: details live in
[IMPLEMENTATION.md](IMPLEMENTATION.md) (how), [DECISIONS.md](DECISIONS.md) (why), [ROADMAP.md](ROADMAP.md) (task
checklist) and [PROGRESS.md](PROGRESS.md) (session log + next step).

**What bddr is:** an automation framework with BDD-style specs (Gherkin), not a BDD-purist tool. It takes the best ideas
from Cucumber, TestNG, Karate, Serenity/JS, Reqnroll, Gauge, Behave, Robot Framework, pytest-bdd, JBehave and
playwright-bdd, on its own architecture: Cucumber's libraries are used only for parsing and expressions, behind
replaceable adapters. TypeScript first, with Java and Python ports planned (same config, events and conformance suite).

---

## 1. Phase overview

| Phase | Scope | State |
| --- | --- | --- |
| 0 Foundations | Monorepo, spec model, Gherkin parsing, stable ids, tags, event schema, conformance skeleton | ✅ Done (CCK parse gate passes) |
| 1 Core runner | Steps, hooks, context, reporters, CLI, config, class steps + DI | ✅ Done (real-project gate passed) |
| 2 Data-driven specs | CSV/TSV/JSON/YAML/XLSX via `@data:` | 🟡 Data core and gate done; composite steps left |
| 3 Orchestration | Groups, dependencies, locks, priorities, parallel/serial, worker processes, logging, step repeat/retry | ✅ Done |
| 4 Resilience | Scenario/group/run retry, flaky, quarantine, rerun + merge, soft asserts, cancellation and time budgets | ✅ Done |
| 5 Reporting + DX | HTML v3 (timeline, dependency graph, history), run history + flakiness score, `bddr history`, living docs, debug, watch, `--shard`, Cucumber Messages | ✅ Done for TypeScript (VS Code extension is a preview; Marketplace listing planned) |
| 6 Ecosystem | Playwright, Selenium and axios plugins, documentation site, npm release 0.2.2; still to do: plugin API extension points, HTTP steps, Allure, AI step catalogue/MCP, v1.0 | 🟡 Plugins and docs done; the rest left |
| 7 Java port | Own Java CLI runner (no JUnit), Maven, Java 17 + virtual threads, same config/events/conformance ([plan](design/java-port.md)) | 🟦 Planned; J0 next |
| 8 Python port | pytest-style runner over the same config, events and conformance suite | ⬜ Not started (planned) |
| Parked | Code-linked Markdown specs; callable scenarios | ⏸ Owner decision: later |

**Health:** `npm run verify` is green: 542 tests (unit, 42 conformance contracts, CLI end to end); feature-check 119 checks, plus the offline example projects. Plugin suites: Playwright 18, Selenium 15, axios 10.
The live `examples/playwright-showcase` project is independently green: **139 scenarios / 569 steps** across 16 feature
files against The Internet, SauceDemo, TodoMVC, JSONPlaceholder, DummyJSON, Playwright documentation and HTTPBin (not
part of root verify because it requires network access). The complete live/project audit is in
[FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md).

---

## 2. What is done (feature inventory)

### 2.1 Specs and selection
- Gherkin `.feature` files (Feature, Rule, Background, Scenario, Scenario Outline, Examples, data tables, doc strings,
  i18n via `language`), and Markdown-with-Gherkin `.md` specs.
- **Stable scenario ids**: `@id:<id>` or `uri::slug(template name)[row]`. They survive edits elsewhere in the file and
  drive dependencies, reruns and report merging.
- **Key/value tags** (`@owner:ann`, exposed as `ctx.scenario.meta`), tag expressions (`@smoke and not @wip`).
- Selection by paths, folders, globs, `file.feature:LINE`, tags, `--name` regex and ids. Dependencies are pulled in automatically (`--no-deps` turns this off).

### 2.2 Steps (glue code)
- Cucumber Expressions and regex patterns, custom parameter types (`defineParameterType`), scoped steps (`{ tags }`),
  ambiguity detection, undefined-step snippets (`bddr snippets`, `--dry-run`).
- Function style (`Given('…', (ctx, …) => …)`) or **class style** with decorators (`@Steps()` + `@Given` …) and a
  **DI container** (`static inject = [...]`, one instance per scenario, `CONTEXT` token, `dispose()`).
- Step options: `timeoutMs`, `retry` (default retry for that step), `concurrent: false` (never repeat in parallel,
  for browser steps).

### 2.3 Hooks: TestNG-style lifecycle

| Level | Hooks | Runs (inline pool) | Runs (process pool) |
| --- | --- | --- | --- |
| run / suite | `BeforeAll`/`AfterAll` (= `BeforeSuite`/`AfterSuite`) | once | once, in the parent |
| worker | `BeforeWorker`/`AfterWorker` | once | once per worker process |
| group | `BeforeGroup`/`AfterGroup` | before the first member / after the last member | per process that runs a member; After* when the last member finishes overall |
| feature | `BeforeFeature`/`AfterFeature` | before the first / after the last scenario of the feature | per process (as for groups) |
| rule | `BeforeRule`/`AfterRule` | same, per Rule | per process |
| scenario | `Before`/`After` (= `BeforeScenario`/`AfterScenario`) | every scenario attempt | in the worker |
| step | `BeforeStep`/`AfterStep` | every step (once, or per attempt with `{eachAttempt:true}`) | in the worker |

Hook options: tag filter, `order`, `alwaysRun`, `timeoutMs`, `name`. Hooks can be functions or decorators on static
methods at every level, plus instance methods in `@Steps` classes for the scenario and step levels. `defer()` cleanups at every
scope. Failure semantics (what is skipped and what still runs) are a documented table, enforced by conformance tests.

### 2.4 Context and data sharing
- Scoped stores: `ctx.run`, `ctx.groups[name]`, `ctx.feature`, `ctx.state` (scenario). Typed `get`/`set`/`getOrSet`.
- `ctx.params` (`-D k=v` / config `params`), `ctx.scenario` (id, name, tags, meta, example row, attempt), `ctx.step`.
- **Scenario-to-scenario data**: `ctx.export(key, value)` and `ctx.from(id).get(key)`, as structured-clone copies. Works
  across worker processes.

### 2.5 Data-driven specs
- `@data:<file>[#selector][?col=val&rows=1-3,7]` on a Scenario, Outline or Examples block. CSV, TSV, JSON (dotted
  selector), YAML and XLSX (sheet selector) are supported.
- `@dataField:<placeholder>=<column>` mapping, `dataDir` with per-profile folders (`<dataDir>/<profile>/file`).
- Data rows get stable ids. Data errors are reported as parse errors on the tag line (exit 2).

### 2.6 Orchestration: groups, dependencies, parallel and serial in one run
- **Groups**: `@group:<name>` or config `groups.x.match`, with modes `parallel` / `serial` / `exclusive`, a `workers`
  cap per group, `dependsOn` other groups, `onDependencyFailure: skip|run`, `priority` and `locks`. Ungrouped scenarios use
  `defaultMode`.
- **Dependencies**: `@dependsOn:<id>` (hard), `@dependsOn:<id>:soft`, `@dependsOn:group:<name>`. Cycles and unknown ids are
  reported before anything runs.
- `@lock:<name>` (mutual exclusion), `@priority:<n>`, `@exclusive`.
- `bddr plan` (text, JSON or Mermaid) and `bddr plan --explain <id>`.
- One command runs parallel and serial work together; the scheduler respects all of the above.

### 2.7 Execution pools
- `pool: 'inline'` (default): async concurrency in one process. `workers` sets the number of lanes.
- `pool: 'process'` (`--pool process`): one Node process per lane, giving real CPU parallelism and crash isolation.
  - The parent owns the plan, scheduling, reports and BeforeAll/AfterAll; workers rebuild the same plan, which is
    checked with a fingerprint.
  - BeforeAll's run store is copied to workers. Exports are synced between workers.
  - A crashed worker fails only its own scenario and its lane respawns; a worker that cannot start stops the run.
  - Each worker gets the `BDDR_WORKER_ID` and `BDDR_WORKER_INDEX` environment variables.

### 2.7b Projects (several browsers, devices or environments in one run)
- `projects: [{ name, tags?, features?, params?, use?, dependsOn? }]`: every selected scenario runs once per project
  (id `<id>@<project>`). Dependencies, exports, groups, features and rules stay inside the project; locks and
  `@exclusive` are global; worker fixtures (the browser) are per project. ADR-029, [design/projects.md](design/projects.md).
- CLI: `--project <name|glob>` (pulls in `dependsOn` projects unless `--no-deps`), `--matrix key=a,b` (projects from
  params), `--set projects.<name>.x=...`; params precedence config < project < `-D` (with a warning).
- Projects run in serial batches by default. `projectMode: 'parallel'` or `--set projectMode=parallel` lets them
  overlap in the shared worker pool. Both modes retain within-project scenario and group concurrency.
- Plugins read `use.<plugin>` with `projectOptions()`: Playwright, Selenium and axios do. Reports: project badge,
  filter and card (HTML), a JUnit suite per feature and project, `[project]` in the console.
- Live verification: Playwright projects pass 18/18 scenarios, including Chromium, Firefox, Pixel 7, API-only,
  matrix, process-pool and `--no-deps` runs. Selenium Firefox selection passes 7/7. Chrome and Chrome-narrow pass
  13/13 through Grid with a matching ChromeDriver. The evidence and clean-install artifact caveat are recorded in
  [FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md).
- The [Profiles vs projects walkthrough](../website/docs/projects.html#profiles-vs-projects) uses the Playwright example
  to run the smoke profile on two browsers and the CI profile on Firefox.

### 2.8 Step-level repeat and retry (inline trailing tags)
- `@repeat:N` (bulk data, e.g. create 100 users, with `{{i}}`/`{{n}}` placeholders), `@retry:N` (until it passes),
  `@delay`, `@backoff`, `@timeout`, `@concurrency` (opt-in, for API/data steps only).
- Scenario-wide defaults: `@stepRetry`, `@stepDelay`, `@stepTimeout`. The `stepAttemptFinished` event records each attempt.

### 2.9 Resilience
- **Scenario retry**: `@retry:N`, `@noRetry`, config `retry {scenario, delay, on, failOnFlaky}`, `--retry`, and
  `setRetryAnalyzer()` (like TestNG's IRetryAnalyzer).
- Retry delays support `backoff`; process crashes can retry on a fresh worker with `retry.workerCrash` or
  `--worker-crash-retry`.
- **Group retry**: `groups.x.retry`, `retryMembers: all|failed` and `scenarioRetry`. Dependents wait until the group settles.
- **Flaky detection**: a pass after a failure is reported, and fails the run only with `--fail-on-flaky`. **`@quarantine`** runs and
  reports a scenario but never fails the build.
- **Run retry**: `--rerun-failed <events.ndjson>`; `bddr report a.ndjson b.ndjson` merges runs into any report format.
- **Soft assertions**: `ctx.soft.check()` / `ctx.soft.run()`.
- **Time budgets**: step/hook timeouts, `@timeout:<dur>` / `scenarioTimeout`, `groups.x.timeout`, and `runTimeout` /
  `--run-timeout`. Programmatic cancellation and Ctrl+C share `ctx.signal`; Ctrl+C exits 130 (SIGTERM 143) after cleanup/report flush.

### 2.10 Logging and reporting
- Levelled logs (`debug`, `info`, `warn`, `error`) via `ctx.log` or the global `log` (from page objects and API clients, attributed
  to the running scenario through AsyncLocalStorage). `ctx.log.image()` attaches screenshots; `ctx.attach()` attaches anything.
- `--log-level` controls the console. Framework diagnostics appear at `debug`.
- Reporters:
  - **console** (pretty or progress, with retry/flaky/quarantine markers)
  - **HTML v3** (one self-contained file, works offline; tabs Overview / Results / Execution / History):
    - **statistics overview**: KPI cards (pass rate with delta vs previous run, duration, parallelism, stability),
      status donut, duration percentiles and histogram, failures grouped by cause, slowest scenarios, breakdown by
      feature, tag and group
    - **data-driven views**: every Examples block / CSV / Excel / JSON data set is one colour-coded table (a row per
      scenario, a column per parameter, source badge, status bar, collapsible scenario template with highlighted
      `<placeholders>`); step data tables and doc strings render as tables tinted by the step status
    - **responsive**: works from phones to wide screens (sticky tab bar, stacked data rows on small screens, filter
      count and empty state, back-to-top)
    - **sharing**: copy summary (Slack/PR text), copy link (tab, search and filters are in the URL), download JSON,
      print/PDF, light/dark theme, per-scenario permalinks, keyboard shortcuts
    - filters, steps, logs with images, attachments, attempts, trimmed stacks (v1)
    - **timeline**: one lane per worker (bars = scenario attempts, retried attempts hatched, worker start-up shown,
      busy %), plus one row per group; bars link to the scenario
    - **dependency graph**: scenarios and groups that depend on each other, laid out left to right; soft
      dependencies dashed
    - **history**: pass rate per run, flakiest scenarios table, and per-scenario trend dots + flaky score
  - **JUnit XML** (Surefire `flakyFailure`; quarantined failures become `<skipped>`; failed run/worker/group hooks become errored cases)
  - **Cucumber JSON**
  - **NDJSON** event stream (versioned schema; the source of truth for every other report)
- **Run history** (`history: true`): one small JSON record per run in `.bddr/history` (last 50 kept). Flakiness
  score = share of runs whose outcome flipped or that passed only after a retry (a consistently failing scenario
  scores 0: it is broken, not flaky). `bddr history` prints the flakiest and slowest scenarios.

### 2.11 Validation, configuration and CLI
- `bddr validate` checks every configured spec without executing tests or parameter transformers: parse/config/plan
  errors, duplicate ids, undefined/ambiguous steps, unused definitions and unmatched hooks. Optional
  `validation.allowedTagKeys` enables tag governance; `--fail-on-warnings` makes warnings fail CI.
- `bddr.config.{ts,mts,js,mjs,json}` via `defineConfig`, `profiles`, and `--set path=value` overrides for any option.
- Commands: `run` (default), `list`, `snippets`, `validate`, `plan`, `report`, `history`. Exit codes: 0 passed, 1 failed,
  2 usage/config/parse error, 130 interrupted, 143 terminated (SIGTERM).

### 2.12 Architecture and quality
- Packages: `core` (model, parsing, plan, events), `runtime` (registry, executor, scheduler, pool), `reporters`, `cli`.
- Plugins (separate packages, peer-dependent on the runtime, so the core has no browser or HTTP dependency): `@bddr/playwright`,
  `@bddr/selenium`, `@bddr/axios`.
- Remote browsers: Selenium supports WebDriver Grid/cloud capability passthrough. Playwright supports native
  WebSocket, Chromium CDP with connection options, and its experimental Selenium Grid path. See [REMOTE-BROWSERS.md](REMOTE-BROWSERS.md).
- Ports and adapters: `SpecParser`, `TagExpressionEngine`, `StepExpressionEngine`. Cucumber libraries are imported only in `adapters/`.
- Language-neutral **conformance suite** (42 contracts with expected JSON) that the Java port must also pass.
- Runnable examples: `examples/basic`, `examples/orchestration`, `examples/resilience`; offline plugin examples
  `examples/playwright-offline`, `examples/selenium-offline`, `examples/axios-offline` (npm 0.2.x); project examples
  `examples/playwright-projects` and `examples/selenium-projects` (repo packages until the project-aware release); the
  standalone `examples/selenium-showcase` and `examples/playwright-showcase` real projects (139 Playwright UI/API
  scenarios across 16 feature files, plus 33 Selenium scenarios, powered by bddr).
- 26 ADRs recording the design decisions (ADR-026: the rename from bddx to bddr).
- Documentation site in `website/` (about 40 pages, Architecture page, offline, no build step for readers), published to GitHub Pages
  by `.github/workflows/pages.yml`.

---

## 3. Quick reference

### 3.1 Tags

| Tag | Where | Meaning |
| --- | --- | --- |
| `@id:<id>` | scenario | stable id (for dependencies, reruns, `ctx.from`) |
| `@group:<name>` | feature/rule/scenario | group membership |
| `@dependsOn:<id>[:soft]`, `@dependsOn:group:<name>` | scenario | wait for another scenario or group |
| `@lock:<name>` / `@priority:<n>` / `@exclusive` | scenario | mutual exclusion / order / run alone |
| `@data:<file>…` / `@dataField:<ph>=<col>` | scenario/outline/examples | external data rows |
| `@retry:N` / `@noRetry` | scenario | scenario retry |
| `@quarantine` | scenario | report, never fail the build |
| `@timeout:<dur>` | scenario | time budget for the whole scenario |
| `@stepRetry:N` / `@stepDelay:<dur>` / `@stepTimeout:<dur>` | scenario | defaults for every step |
| `@repeat:N` `@retry:N` `@delay:<dur>` `@backoff:<x>` `@timeout:<dur>` `@concurrency:N` | end of a step line | step repeat / retry |

### 3.2 Config options
`features`, `steps`, `tags`, `name`, `reporters`, `params`, `stepTimeoutMs`, `failFast`, `strict`, `language`, `dataDir`,
`workers`, `pool`, `groups` (mode, workers, dependsOn, onDependencyFailure, priority, locks, match, retry, retryMembers,
scenarioRetry, timeout), `defaultMode`, `logLevel`, `retry` (scenario, delay, backoff, workerCrash, on, failOnFlaky),
`scenarioTimeout`, `runTimeout`, `validation`, `history` (true or {dir, keep}), `profiles`.

### 3.3 CLI flags
`-c/--config`, `-p/--profile`, `-t/--tags`, `--name`, `-f/--format`, `-D/--define`, `--dry-run`, `--fail-fast`,
`--no-strict`, `--timeout`, `-w/--workers`, `--pool`, `-s/--set`, `--log-level`, `--no-deps`, `-r/--retry`,
`--worker-crash-retry`, `--run-timeout`, `--fail-on-flaky`, `--rerun-failed`, `--fail-on-warnings`, `--plan-format`, `--explain`,
`--top` (with `bddr history`). Commands: `run`, `list`, `snippets`, `validate`, `plan`, `report`, `history`.

---

## 4. What remains

### 4.1 Next (in order)
1. **Release readiness for v0.1** (nothing here is built yet)
   - DONE (2026-11-23): MIT licence, package metadata, CI and release workflows, the three small fixes.
   - DONE: `@bddr/core`, `runtime`, `reporters`, `cli`, `playwright`, `selenium` and `axios` are published on npm (now at 0.2.2, released 2026-12-06;
     via Trusted Publishing, no token needed); the docs use `npm i` and no longer say "Not on npm yet" anywhere.
   - DONE (2026-11-28): removed the `bddr migrate` codemod (and its help text, tests and docs mention) now that the bddx-to-bddr
     migration is long complete and no bddx-era projects remain to migrate.
   - Screenshots: DONE (2026-11-29). `first-run-terminal.png` and `debug-prompt.png` were retaken by the owner;
     `first-project-report.png`, `data-driven-report.png` and `report-overview.png` were regenerated from a clean passing
     Playwright showcase run (139/139, 3 flaky recovered by retry) rendered in real Chrome. No image shows "bddx" any more.
   - DONE (2026-11-28): ran the live Playwright showcase (139/139) and Selenium showcase validation/Firefox smoke. Full
     Selenium Chrome coverage is blocked until ChromeDriver matches the installed Chrome; see
     [FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md).
   - DONE (2026-11-29): CI runs `npm run verify` on Node 20 and 22, the three plugin test suites, and the offline feature-check
     (`.github/workflows/ci.yml`). The three small fixes were already in (`--shard` with `@exclusive` warns, now also with projects;
     `bddr docs` defaults `--results` to the latest history run, then `reports/events.ndjson`; `AfterWorker` does not run after a failed
     `BeforeWorker`), each now covered by a test.
2. **Phase 5: done for TypeScript** (the owner confirmed the VS Code extension work complete on 2026-11-29, including the packaged extension on other platforms)
   - Only left: re-check the extension against the Java and Python runners once those ports exist (Phases 7 and 8). The [VS Code guide](../website/docs/vscode.html) covers installation, examples and troubleshooting. The [TypeScript preview](../extensions/vscode/README.md) supports authoring, navigation, runs and debugging. See the [extension plan](design/vscode.md) for Java and Python.
3. **Phase 6: ecosystem (remaining)**
   - Plugin API extension points: data loaders, reporters, parameter types, retry analyzers, plan modifiers.
   - HTTP step library (Karate-style JSON matching).
   - Allure reporter.
   - MCP server for AI assistants (the step catalogue, `bddr steps --json`, is done).
   - TypeScript v1.0 release.
   - Already done: Playwright, Selenium and axios plugins (`plugins/`), with fixtures, automatic failure screenshots and traces.
4. **Phase 7: Java port**
   - Own Java `bddr` CLI runner (no JUnit dependency), annotations, Maven build and plugin; VS Code via the editor contract, IntelliJ later. Plan: [design/java-port.md](design/java-port.md).
   - Same config schema, event schema and reports; must pass `conformance/` unchanged.
5. **Phase 8: Python port** (new)
   - Same config and event schema, must pass `conformance/` unchanged. Decide the runner shape first (own CLI like the TypeScript one,
     or a pytest plugin).

Done in Phase 5 (kept for reference): debug mode (`--debug`, `--debug-step`, `--inspect`), Cucumber Messages (`-f messages`), watch
mode (`--watch`), CI sharding (`--shard i/n`), living documentation (`bddr docs`). Details are in [IMPLEMENTATION.md](IMPLEMENTATION.md)
and the session log in [PROGRESS.md](PROGRESS.md). Limits worth knowing: Cucumber Messages leaves out scenarios from `@data` files and
does not emit hooks; `--shard` keeps dependent scenarios, groups and locks together on one machine.

### 4.2 Smaller leftovers
- **Phase 2:**
  - text-defined composite steps (`.steps.md` / `.concept`)
  - SQL/HTTP data providers (with the plugin API)
- **Gauge-style Markdown specs:** today `.md` means Markdown-with-Gherkin. This overlaps with the parked code-linked
  Markdown work.

### 4.3 Known limitations
- With the process pool:
  - feature/group/rule hooks run once per process that runs a member
  - `ctx.feature`/`ctx.groups` stores and module-level variables are per process
  - share state across processes with `ctx.export`/`ctx.from` or an external system
- A worker crash in the middle of a scenario loses that worker's After* hooks.
- JavaScript promises cannot be forcibly stopped in the inline pool; framework waits stop promptly, and user code
  should pass `ctx.signal` to cancellable APIs. Process-pool cancellation terminates the lane.
- `bddr list` does not load support code, so it cannot flag undefined steps; use `--dry-run` for that.
- Run-level hook failures are summarised in the console's "Hook failures" section, not per scenario.

### 4.4 Parked (owner decision; do not start without the owner)
- **Code-linked Markdown specs**: free-form Markdown that links to step code (TS/Java symbols or file:line) and becomes
  the report. Design: [design/code-linked-markdown.md](design/code-linked-markdown.md).
- **Prompt-driven tests** (prompt + approved checks, compiled to TypeScript, healed under a gate): POC done and
  parked on the branch `poc/prompt-tests` (see `poc/prompt-tests/FINDINGS.md` there). Resume only on the owner's call.
- **Callable scenarios** (`Given I run scenario "X"`): parked. Dependencies, exports and repeat steps cover the
  current needs.

---

## 5. Where ideas came from

| Idea | Inspired by |
| --- | --- |
| Gherkin specs, expressions, tag expressions | Cucumber |
| Hook lifecycle (suite → group → feature → scenario → step), groups, dependencies, retry analyzer, priorities | TestNG |
| Data from CSV/Excel, soft assertions, HTTP-style steps (planned) | Karate, Gauge, Robot Framework |
| Class steps + DI container, scenario context | Reqnroll/SpecFlow, Serenity/JS |
| Rerun failed + report merge, flaky/quarantine | Surefire/Maven, pytest plugins |
| Fixture-like scoped stores with `defer()` | pytest / pytest-bdd |
| Browser-aware execution (Playwright plugin) | playwright-bdd |
| Living documentation (done); Markdown specs (parked) | Gauge, Serenity |
