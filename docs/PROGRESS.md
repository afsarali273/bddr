# Progress log

The single source of truth for "where are we" and the session history. Update it at the end of every work session
(see CLAUDE.md). For a feature-by-feature summary of what is done and what remains, see [STATUS.md](STATUS.md).

## Current state (2026-11-23)

- **Phases 0, 1, 3, 4:** done. **Phase 5:** done except the VS Code extension (HTML v3, run history, living docs, debug, watch,
  `--shard`, Cucumber Messages). **Phase 2:** data core done (composite steps + Phase 2 gate remain).
- **Phase 6:** Playwright, Selenium and axios plugins and the documentation site are done; plugin API extension points, HTTP steps,
  Allure, MCP, npm release and v1.0 remain.
- **Name:** renamed from bddx to bddr (ADR-026). Repo: https://github.com/afsarali273/bddr; docs site on GitHub Pages.
- **Health:** `npm run verify` green (235 of 236 tests; the failing one is `watch.test.ts`, a sandbox file-cleanup problem) plus the
  offline examples. The live Playwright and Selenium showcases have not been run since the rename.
- **Working copy:** `/Users/afsarali/Repository/AI_Projects/BDD_Framework`, remote `git@github.com:afsarali273/bddr.git`
  (SSH; the owner pushes from their Mac).
- **Framing (owner):** an automation framework with BDD-style specs, not BDD-purist. Practical features first.

## Next up

The ordered list is in [STATUS.md](STATUS.md) section 4.1: release readiness for v0.1 (retake screenshots, run the live
showcases, CI), then [cross-platform extension verification](design/vscode.md), Phase 6 leftovers, and the Java and Python ports.
The [remote browser guide](REMOTE-BROWSERS.md) includes the Grid and cloud settings for a credentialed provider smoke run.

Parked by the owner for a later phase: **code-linked Markdown specs** (see `docs/design/code-linked-markdown.md`) and callable
scenarios. Do not start them without the owner.

## Known gaps / caveats

- `.md` specs use Cucumber's Markdown-with-Gherkin (MDG) syntax (`# Feature:`, `## Scenario:`, `* Given`), not Gauge's
  format. Gauge-style Markdown overlaps with the parked code-linked Markdown design.
- Process pool: feature/rule/group hooks run once per process that runs a member; `ctx.feature`/`ctx.groups` stores
  and module-level variables are per process. Cross-process state: `ctx.export`/`ctx.from` or an external system.
- A worker crash mid-scenario loses that process's After* hooks (the scenario fails; the lane respawns).
- Inline JavaScript promises are cooperative: framework waits abort promptly, but user operations should consume
  `ctx.signal`; process-pool cancellation terminates the lane.
- Console reporter prints logs (by `--log-level`) but not attachments (those are in HTML/NDJSON).
- Run-level hook failures are summarised under "Hook failures:" in console output, not per scenario.
- `bddr list` does not load support code, so it cannot flag undefined steps (use `--dry-run`).
- No `attempt` hook level: by design (scenario hooks run per attempt; step hooks have `eachAttempt`).

## Session log

### 2026-11-15: Session 1 (Phase 0 + Phase 1 core)

Built and verified in the assistant's cloud workspace (also verified from a clean copy: `npm install && npm run verify`).
Delivered to the user as `bddr-session1.zip` (source only: no `node_modules`, `dist`, `reports`) to extract into
their `BDD_Framework` folder, because the session could not write to their computer directly.

- Scaffolding: npm workspaces, `tsconfig.base.json` + per-package project references, vitest with source aliases,
  `tsconfig.test.json` for type-checking tests.
- core: model, Gherkin compile with AST index, stable ids, tags, selection, event schema v1, EventBus.
- runtime: SupportRegistry (lazy expression compile, scoped steps, ambiguity, snippets), global API,
  Executor (run/feature/rule/scenario/step hooks, failure semantics table, dry run, fail-fast, strict),
  Store/Scope with defer, DataTable/DocString, timeouts.
- reporters: console (pretty/progress), ndjson, junit; `createReporter` spec parsing.
- cli: config loading through tsx, profiles, discovery with `file:line`, `run` and `list`, exit codes.
- conformance: README with step vocabulary, 5 features + expected JSON, TS runner.
- examples/basic: basket feature with background, outline (2 Examples blocks), rule, custom parameter type, hooks.
- Docs: README, CLAUDE.md, IMPLEMENTATION.md, DECISIONS.md (ADR-001…009), ROADMAP.md, this file.

### 2026-11-15: Session 1b (moved into the user's folder)

- User extracted the zip into `BDD_Framework`. Restored `.gitignore` (lost in extraction), ran `npm install`
  and `npm run verify` on the user's Mac: 47 tests pass, example passes.
- From now on all work happens directly in this folder (see CLAUDE.md "Where to work").

### 2026-11-15: Session 2 (Phase 1 finished, Phase 2 data core)

Worked directly in the user's folder via device shell.
- Git repo created; first commit `aad9aef`; remote switched to SSH; user pushed.
- runtime: `decorators.ts` (class steps + DI), `api.ts` functions double as decorators (ADR-010). Found and fixed a
  hang: exporting `then` made the package thenable. `vitest.config.ts` gained a TC39-decorator pre-compile plugin.
- reporters: `cucumber-json` (+ `json` alias); events: additive `keyword`, `description`, `feature{…}`,
  `example.source/sourceRow` on `PlannedScenario`.
- cli: `bddr snippets`; `dataDir` option; parse via `parseSpecAsync` with a file data loader (also in `list`).
- core: `data/` (CSV parser, loader, providers), `parseSpecAsync`, AST injection (ADR-011), template-name ids (ADR-013).
- deps: `yaml`, `exceljs` in core; root override uuid ^11.1.1 (ADR-012); lockfile regenerated; `npm audit` clean.
- tests: decorators (5), cucumber-json (1), snippets + data CLI (2), data (9), conformance `data.feature`.
- example: `checkout.feature` (class steps), `pricing-data.feature` (CSV + XLSX + qa profile), `data/make-xlsx.mjs`.

### 2026-11-15: Session 2b (own architecture: ports + adapters, TestNG lifecycle names)

- Commit `d66f13d` (Phase 1 complete + Phase 2 data core).
- Ports & adapters (ADR-014): `core/src/ports.ts` (`SpecParser`, `TagExpressionEngine`), `core/src/spec-parsers.ts`
  (registry by suffix, `parseSpecFile`, `specFileGlobSuffix`), `core/src/adapters/cucumber-gherkin.ts` (moved from
  `gherkin.ts`), `core/src/adapters/cucumber-tag-expressions.ts`, `runtime/src/ports.ts` (`StepExpressionEngine`),
  `runtime/src/adapters/cucumber-expressions.ts`; `SupportRegistry({ engine })`. CLI uses `parseSpecFile`.
- Hooks: `BeforeSuite`/`AfterSuite` aliases; hook decorators on static methods for every level (`staticHookDecorator`).
- Owner's code-linked Markdown idea captured in `docs/design/code-linked-markdown.md` (parked); Gauge-style Markdown
  item removed from Phase 2.

### 2026-11-15: Session 3 (Phase 3: orchestration)

- Commit `74ff469` (ports & adapters).
- core: `plan/` — `types.ts` (vocabulary), `planner.ts` (`buildPlan`, closure, validation, cycles, `explainNode`),
  `render.ts` (text, mermaid, JSON). Selection matched by id, not object identity (bug found by tests).
- runtime: `scheduler.ts`; `executor.ts` top half rewritten around the plan: lazily opened, ref-counted feature/rule/group
  scopes; `BeforeGroup/AfterGroup`; `ctx.groups`, `ctx.export`, `ctx.from`; workerId = slot `w1..wN`.
- events: `groupStarted/Finished`, `planReady.workers/groups`, orchestration fields on `PlannedScenario`; HookLevel `group`.
- cli: `prepareRun()` shared by run/plan; `bddr plan` (`--plan-format`, `--explain`); `-w/--workers`, `--no-deps`; config
  `workers`, `groups`; all configured specs parsed so cross-file deps resolve.
- tests: planner (5), orchestration (12, timing-based; ran 3× stable), CLI plan/deps/orchestration (3), conformance
  `dependencies.feature` (expected.json gained `config`).
- example: `examples/orchestration` (4 groups, exports, group hooks, exclusive report), npm scripts
  `example:orchestration`, `plan:orchestration`; `verify` runs both examples.

### 2026-11-15: Session 3b (config overrides, defaultMode, logging)

- Owner asked: run parallel + sequential in one command (already true via groups), config from CLI, proper log levels.
- cli: `-s/--set path=value` (`applySetOverrides`, `OPTION_KEYS`), `--log-level`, config `defaultMode`, `logLevel`;
  `[bddr:debug]` CLI diagnostics on stderr; console reporters receive the log level (`withLogLevel`).
- core: `LogLevel`, `LOG_LEVELS`, `logLevelEnabled`; `log` event gains `level`, `source`, `data`; planner `defaultMode`
  and implicit `default` group (`PlanGroup.implicit`).
- runtime: `logger.ts` (`createLogger`, global `log`, `withLogger` via AsyncLocalStorage); steps/hooks run inside it;
  executor framework debug logs; implicit groups excluded from hooks/stores/events.
- reporters: console buffers scenario logs under the result line, `logLevel` threshold (default warn), data inline.
- example: orchestration steps log at info/debug/warn incl. a helper using global `log`.
- tests: logging (3), console levels (3), defaultMode (3 planner + 1 scheduler), CLI `--set`/`--log-level` (2) +
  `applySetOverrides` unit (1); two older tests now ignore framework logs. 102 total.

### 2026-11-15: Session 3c (logs in reports, images, HTML report)

- Owner: logs must be in reports and console, with screenshots/images.
- core: log event `attachment`. runtime: `ctx.log.image`, bytes-as-data → image, `sniffMediaType`, global `log.image`.
- reporters: `logs.ts` (`LogIndex` with framework filter, `formatLogLine`), new `html.ts` reporter (`html`), JUnit
  `<system-out>/<system-err>` (CDATA-safe), Cucumber JSON step `output` + log-image embeddings + `before` hook output,
  console default level info + image marker.
- examples: both configs write `reports/report.html`; orchestration logs generated PNG "screenshots"
  (`steps/fake-screenshot.ts`, no browser needed).
- Verified the HTML visually (headless Chrome screenshots: images inline, level filter, framework toggle).
- tests: +5 (107).

### 2026-11-15: Session 3d (step-level repeat/retry)

- Owner: framing = automation framework with BDD-style specs (practical over BDD-purist); calling scenarios parked.
- core: `step-tags.ts` (`extractStepTags`, `scenarioStepDefaults`, `parseDuration`), `StepInstance.tags/run`, parser
  errors for bad tags; events `stepAttemptFinished`, `stepFinished.mode/attempts`, `log.attempt`.
- runtime: attempt loop in `runStep` (retry with delay/backoff, repeat with `{{i}}`/`{{n}}` and `runRepeat`
  concurrency), `attemptContext`, `eachAttempt` hooks, definition `retry` and `concurrent:false` guard,
  `ctx.step.attempt/of/mode`.
- reporters: `attemptsNote`; console/HTML/JUnit show attempts; HTML per-attempt list.
- example: `examples/basic/features/bulk-and-polling.feature` (100 users ×10 concurrency, polling with retry).
- conformance: `step-repeat-retry.feature` + 2 vocabulary steps. Tests: +14 (121).

### 2026-11-15: Session 4 (Phase 4: resilience)

- core: events `willRetry/flaky/quarantined` on scenarioFinished, `groupRetrying`, group start/finish `attempt`, summary
  `flaky/quarantined/retried`; planner `PlanNode.retry/quarantined` (`@retry`, `@noRetry`, `@quarantine`, group
  `scenarioRetry`), `PlanGroup.retry/retryMembers`; `events-merge.ts` (`parseNdjson`, `finalResults`, `idsToRerun`,
  `mergeEventStreams`).
- runtime: `runNode` retry loop, `shouldRetry` (attempts, `retry.on`, analyzer), `settleGroup` (group retry: re-open
  scopes, requeue), summary from final attempts, soft assertions (`ctx.soft`), scenario time budget; scheduler retry-group
  settling; `setRetryAnalyzer`, `RetryOptions`.
- cli: config `retry`, `scenarioTimeout`; `-r/--retry`, `--fail-on-flaky`, `--rerun-failed <file>`; `bddr report`.
- reporters: console retry/flaky/quarantine display; JUnit `<flakyFailure>` + quarantined → skipped; HTML badges,
  earlier attempts, group retries, trimmed stack traces.
- examples/resilience (+ `npm run example:resilience`, in `verify`); fixture `rerun-project`; conformance
  `scenario-retry.feature` (+1 vocabulary step). Tests now 137.

### 2026-11-15: Session 5 (worker processes)

- runtime: `pool.ts` (protocol, `ProcessPool`, `serveWorker`, `planFingerprint`, `WorkerCrashedError`/`WorkerInitError`);
  Executor coordinator mode (`pool` option: `runRemote`, `releaseRemote`, run-store seed) and worker mode
  (`remoteWorker`: `initWorker`, `runAssigned`, `closeScopes`, `shutdownWorker`); hook level `worker`
  (`BeforeWorker`/`AfterWorker`, inline = once); groupStarted/Finished carry `attempt` on group retries.
- cli: config `pool`, `--pool inline|process`, `worker.ts` entry, `prepareWorker`, SIGINT kills workers.
- examples/orchestration: fake backend moved from memory to a temp file (BeforeAll → run store) so it runs in both
  pools; `npm run example:orchestration:process` in verify.
- tests: `runtime/test/pool.test.ts` (fake in-process pool: protocol, hooks, exports, retries, crash, BeforeWorker
  failure, inline worker hooks); CLI e2e `fixtures/pool-project` (real processes, crash, init failure, parity). 148 tests.

### 2026-11-15: Session 5b (documentation pass)

- New `docs/STATUS.md`: one-page summary of everything done (feature inventory, hook lifecycle table, tag/config/CLI
  reference) and everything remaining (next phases, leftovers, known limitations, parked items, idea sources).
- Brought README, CLAUDE.md, ROADMAP, IMPLEMENTATION (package tables: plan/, step-tags, events-merge, scheduler, pool,
  logger, worker.ts) and this file in line with the code; CLI help lists the `html` reporter.

### 2026-11-15: Session 6 (`bddr validate` + resilience completion)

- cli: new `bddr validate` / `validateProject()` with structured errors and warnings for parse/config/plan problems,
  duplicate ids, undefined/ambiguous steps, unused definitions, unmatched hooks and optional tag governance;
  `--fail-on-warnings`. Matching does not run parameter transformers.
- runtime/core: `ctx.signal`, external cancellation, abort-aware hooks/steps/delays, group-attempt budgets, run budget,
  graceful Ctrl+C (exit 130), scenario retry backoff, worker-crash retry on a fresh process; new config
  `groups.x.timeout`, `runTimeout`, `retry.backoff`, `retry.workerCrash` and CLI flags.
- tests: validation fixture, inline and process time budgets, programmatic cancellation, Ctrl+C, retry backoff and
  worker crash recovery. 157 tests pass; ADR-022 records the semantics.

### 2026-11-15: Session 7 (real Playwright UI/API project)

- added standalone `examples/playwright-showcase` TypeScript project using local bddr packages and Playwright 1.65.1;
  bddr remains the runner, while Playwright provides Chromium and its API request context.
- 66 scenarios / 289 steps: 30 UI scenarios against The Internet, 33 API scenarios against JSONPlaceholder, two
  prerequisite health scenarios and one deterministic scenario-retry demonstration.
- exercises process workers, worker/group/feature/scenario/step hooks, browser-per-worker/page-per-scenario lifecycle,
  groups/dependencies/exports, outlines, CSV `@data`, tables, doc strings, custom parameter types, class DI, soft
  assertions, repeat concurrency, retry/flaky reporting, budgets, logging, screenshots/JSON attachments and reports.
- verification: standalone TypeScript compile and `bddr validate --fail-on-warnings` are clean; complete live run passed
  all 66 scenarios (one deliberately flaky pass on attempt 2). Root unit/conformance/example verification remains
  separate so offline CI is deterministic. ADR-023 records target and isolation choices.

### 2026-11-15: Session 8 (mixed serial/parallel expansion)

- added six feature files and 53 new scenarios: SauceDemo authentication/inventory (20, serial), TodoMVC lifecycle/
  filtering (15, parallel), DummyJSON products/users (15, serial), plus three additional target-health rows.
- expanded the single plan to six named groups: serial `health`, `sauceDemo`, `dummyJson`; parallel `theInternet`,
  `jsonPlaceholder`, `todoMvc`, with group dependencies and worker caps visible in `bddr plan`.
- live verification: `bddr validate` reports 119 scenarios / 504 steps / 87 definitions with zero errors or warnings;
  complete process-pool run passes all 119 scenarios and 504 steps, including the intentional retry/flaky scenario.
- corrected public-target selector timing and documented the expanded matrix in the showcase README, status, roadmap and
  implementation notes.

### 2026-11-15: Session 9 (Phase 5 reporting: HTML v2 + run history)

- Owner chose Phase 5 reporting for this session (overriding the session-8 note). Committed sessions 6–8 work first
  (`0cc28ae`). The local `node_modules` had macOS-only rolldown/esbuild binaries; Linux arm64 binaries were unpacked
  next to them (no package.json/lock change) so the cloud VM can run vitest/tsx.
- core: `history.ts` (`HistoryRecorder`, `loadHistory`, `saveHistory`, `scenarioHistory`, `rankScenarios`); event
  `workerStarted`.
- reporters: `html-views.ts` (timeline per worker lane with retried attempts, worker start-up and group rows;
  dependency graph; history view with pass-rate bars, flakiest table, trend dots, flaky score); html.ts wiring + anchors.
- runtime: ProcessPool emits `workerStarted`. cli: config `history`, record after each run (not dry runs), previous runs
  passed to html reporters, `bddr history [--top n]`. `.bddr/` gitignored.
- tests: core history (score, recorder, keep/load), reporters v2 views, CLI e2e (history + workerStarted). 164 tests.
- Not committed by this session: `examples/playwright-showcase/src/pages/` (created concurrently by another session).

### 2026-11-15: Session 11 (HTML report v3: statistics + redesign, JUnit hook failures)

- Ran the Playwright showcase from the cloud VM: live targets and browsers are unreachable there (validate/plan/dry-run
  and a failing `@health` run only). That run exposed a JUnit gap: failed run/worker/group/feature hooks were dropped, so
  JUnit showed 0 failures while the run was FAILED. Fixed: they now appear as errored test cases in a `Hooks` suite.
- HTML report v3 (`html.ts`, new `html-stats.ts`): tabs Overview / Results / Execution / History; Overview has KPI cards
  (pass rate with delta vs previous run, scenarios, steps, wall time, parallelism, stability), status donut, steps bar,
  duration percentiles + histogram, failures grouped by cause (numbers normalised), slowest scenarios, retried/flaky,
  breakdowns by feature, tag and group (rows link into filtered Results).
- Sharing/UX: Copy summary (Slack/PR text), Copy link (tab + search + filters live in the URL hash), Download JSON
  (`#bddr-data`, also embedded), Print/PDF styles, light/dark/auto theme, per-scenario permalinks, copy-error buttons,
  clickable tag chips, "Failures only" preset, shortcuts `/` `n` `p` `1`-`4`.
- Statistics come from one function (`computeStats`, exported) so cards, summary text and JSON agree.
- tests: JUnit hook failure, html v3 (tabs, JSON payload, computeStats, history delta). 178 tests. Verified interactions in
  headless Chrome (routing, filters, clipboard, download, dark theme).
- Not run live: the Playwright showcase end to end (needs network + `npx playwright install chromium` on the Mac).

### 2026-11-15: Session 12 (Page Objects + ungrouped independent targets)

- Added SauceDemo and TodoMVC Page Object Models under `examples/playwright-showcase/src/pages/`; migrated their UI
  step definitions so selectors, waits and component actions are centralized outside Gherkin glue.
- Added six deliberately ungrouped `@independent` scenarios across two new feature files: Playwright documentation UI
  checks and HTTPBin API checks. They have no named group or group dependency and can run independently with
  `npx bddr run --tags @independent`.
- Validation now reports 125 scenarios / 523 steps / 96 definitions with zero errors or warnings. The independent
  run passed all 6 scenarios and 19 steps; the migrated SauceDemo/TodoMVC run passed 41 scenarios and 148 steps.
- follow-up (same session): data-driven display. `html-data.ts`: one table per Examples block / `@data` source (rows stay
  normal scenario cards so filters, permalinks and shortcuts keep working; the summary line is a CSS-grid row, columns =
  parameters, failing row shows its error inline), template with `<placeholders>`, step data tables and doc strings.
  Event schema: `planReady` steps gain optional `arg` (additive). Dependency graph shows how many scenarios have no
  dependencies. 178 tests.
- follow-up 2 (same session): UI/UX + responsive pass (`html-responsive.ts`). Sticky tab bar with a status chip (header
  scrolls away), sticky filter bar on desktop, "N of M shown" count, empty-filter state with reset, empty features and
  datasets hide when filtered, back-to-top button, focus outlines. Breakpoints 900/720/520px: two-column KPIs, single
  column cards, scrolling action row, stacked label/value cards for data rows, scrollable timeline, hidden status bars in
  breakdown tables. Verified at 390, 820 and 1360px in headless Chrome (no horizontal overflow). 178 tests.
- follow-up 3 (same session): data sets with more than 5 parameters keep the table layout on every screen size and scroll
  sideways (pinned status + row number, visible scrollbar, "scroll sideways" hint, inline error and expanded body stay in
  view); 5 or fewer stay compact (stacked cards on phones). Verified with a 14-column CSV at 390 and 1360px. 178 tests.

### 2026-11-15: Session 13 (debug mode)
- Added `--debug`, `--debug-step`, `--inspect [port]`. Runtime: `DebugController` (`runtime/src/debug.ts`) called from `Executor.runStep`
  (before a step; after a final failure, with retry-the-step). Debugging disables timeouts and scenario/group retries.
  CLI: readline prompt (`cli/src/debug.ts`, injectable IO), `forDebugging()` in `run.ts`. Tests: `runtime/test/debug.test.ts`, `cli/test/debug.test.ts`, 2 CLI tests. 190 tests green.
- Added `--shard i/n` (`core/src/plan/shard.ts`, `parseShard`/`shardPlan`; union-find units over deps/groups/locks + LPT packing by history avg). Tests: `core/test/shard.test.ts` + CLI. 197 tests green.
- Added `--watch` (`cli/src/watch.ts`, `cli/test/watch.test.ts` incl. an end-to-end edit-and-rerun test). 200 tests green.
- Added Cucumber Messages reporter (`reporters/src/messages.ts`, `-f messages`), 2 CLI tests (parseEnvelope validation, retry attempts). New deps on `@cucumber/gherkin`/`messages` in reporters.
- Added `bddr docs` living documentation (tests: `reporters/test/living-docs.test.ts`, CLI test; DOM behaviour checked in jsdom). 208 tests green.
- Added fixtures (`defineFixture`, scenario/worker scope, teardown with status), `inject()` for classes and page objects, plugins (`definePlugin`, config `plugins`). Guide: docs/FIXTURES.md, ADR-025. Tests: runtime/test/fixtures.test.ts (11), cli/test/fixtures.test.ts (4: inline, process pool, shards, missing plugin). 223 tests green.
- Added `plugins/playwright` (`@bddr/playwright`, standalone package, peer deps playwright + @bddr/runtime; `npm run verify` there: 7 tests with a fake Playwright). Offline example `plugins/playwright/example` (API scenarios verified live here; UI needs `npx playwright install` on a machine with browsers). Runtime: fixture teardown now gets `ctx`; fixtures are also detected from `ctx.name` / `const { name } = ctx` in function bodies.
- Added serial features: `@serial` on a Feature or Rule, config `featureMode: 'serial'` + `@parallel` opt-out (docs/SERIAL-FEATURES.md, runtime/test/serial-feature.test.ts, 7 tests). Verified live: basic example, process pool, 3 workers: 0 overlaps within a feature, features in parallel. 230 tests green.
- Added feature-scoped fixtures (`scope: 'feature'`, also in BeforeFeature hooks), `afterScenario` for feature/worker fixtures, `ctx.scenario.serial`, scheduler affinity (process pool: a serial feature stays on one worker process). Playwright plugin: `reuseContext: 'serial'` / `@reuseContext` / `@freshContext` (sharedContext/sharedPage). Tests: runtime fixtures (13), affinity (2), CLI serial session in the process pool (x3), plugin (12). 235 bddr tests green.
- NEXT: run the example UI scenarios on the Mac (incl. features/journey.feature); migrate examples/playwright-showcase to the plugin; Selenium/HTTP plugins; VS Code extension.

### 2026-11-15: Showcase migrated to `@bddr/playwright`

- `examples/playwright-showcase` no longer launches Playwright itself: `bddr.config.ts` has `plugins: [playwright({...})]`
  (context baseURL/viewport, request baseURL/headers, `actionTimeoutMs`, screenshot on failure). Removed BeforeWorker/
  AfterWorker, the `@ui` Before/After hooks and the BROWSER/API/PAGE plumbing from `src/support/`. Steps use `ctx.page`,
  `ctx.request`, `inject('page')`; `hooks.ts` imports `@bddr/playwright` for types. `-D headless=false` became `-D headed=true`.
- Added dependency `@bddr/playwright: file:../../plugins/playwright` (plugin must be built: `npm run build` there).
- Verified from the VM with real Chromium (installed, plus libxdamage1 unpacked to a local dir via LD_LIBRARY_PATH):
  full run 125/125 scenarios, `--pool process` 4 workers. First run showed the helper-reads-`ctx.page` pitfall
  (fixed in `independent-ui.steps.ts`, documented in the plugin README).
- Uncommitted: this and the other session's showcase work (`features/independent/`, `src/pages/`, ...). package-lock.json
  not regenerated: run `npm install` in the showcase on the Mac.

### 2026-11-15: Playwright plugin exposes the whole Playwright API

- Plugin: `expect` fixture (Playwright's web-first assertions from the optional peer `@playwright/test`; `expectTimeoutMs`),
  `newContext` fixture (extra contexts closed after the scenario), options `device`/`-D device`, `testIdAttribute`,
  `connect`, `cdpUrl`. 17 plugin tests. Showcase `ui.steps.ts` now uses `expect` (36 @the-internet scenarios pass on real Chromium).
- Bug fixed in cli: `--set` crashed (`DataCloneError`) when the config held a plugin object (a function); it now copies only
  the paths it changes. Regression test added.
- Root `tsconfig.test.json` excludes `examples/playwright-showcase` (its own `tsc` checks it; the cli fake-browser fixture
  declares a conflicting global `page` type).
- Showcase now uses the new plugin features: `expect` (ui/saucedemo/todomvc steps), `testIdAttribute: 'data-test'` +
  `getByTestId` page objects, `trace: 'only-on-failure'`, `expectTimeoutMs`, and `features/plugin/` (`@serial @reuseContext`
  journey, `newContext` two-user isolation, device emulation). 131 scenarios / 539 steps pass on real Chromium (process
  pool 4 workers and inline); plugin 17 tests; root verify 236 tests.

### 2026-11-15: `@bddr/selenium` plugin

- New `plugins/selenium` (separate package, same shape as the Playwright plugin): fixtures `selenium`, `driver`, `open`,
  `wait`, `newDriver`, `sharedDriver` (feature scoped); options browser/headless/args/capabilities/server (Grid)/baseURL/
  windowSize/timeouts/screenshot/`reuseSession` (`@reuseSession`, `@freshSession`); `-D browser|headed|server|baseURL`.
- 12 tests with a fake selenium-webdriver; `example/` project (local shop server, login + `@serial @reuseSession` journey).
- Verified with REAL Firefox 160 via Selenium Manager from the VM (inline and `--pool process -w 2`: 5/5 scenarios; a failing
  scenario attaches a PNG). Needed libgtk-3/libcolord2/libdbus-glib/libxdamage unpacked locally (LD_LIBRARY_PATH); not needed on a Mac.
  A real run caught a bug the fake missed: `Builder.withCapabilities()` replaces the browser name, so it is called before `forBrowser()`.
- Not tried: Chrome/Edge/Safari and a remote Grid (Chrome-for-Testing downloads are blocked in the VM).

### 2026-11-15: `examples/selenium-showcase`

- New project with 33 scenarios / 107 steps in 6 feature files (the-internet + SauceDemo), using only `@bddr/selenium`.
  Passes on real Firefox 160 in the process pool (3 workers, 97s); the SauceDemo group also passes with `--pool inline`.
- Plugin fixes found by it: `wait(until.elementLocated(..))` now types as `WebElement` (overloads); the plugin loads the
  PROJECT's `selenium-webdriver` (createRequire from cwd) because `until.*` conditions use `instanceof` and a second copy
  (linked/duplicated install) made `driver.wait` reject them ("Wait condition must be a promise-like object").
- Not tried: Chrome/Edge/Safari, a remote Grid. package-lock for the new project is not committed-checked; run `npm install` on the Mac.

### 2026-11-15: `@bddr/axios` plugin (API testing)

- New `plugins/axios`: fixtures `axios`, `api` (instance with baseURL/headers/timeout/auth, 4xx/5xx do not throw),
  `newApi`; call log attached as `api-calls.json` (only-on-failure by default; Authorization/cookie headers masked,
  bodies truncated); `-D token`, `-D baseURL`; loads the project's axios (createRequire from cwd).
- 9 tests with REAL axios against a local server; `example/` project (6 scenarios, local products API) passes inline and
  `--pool process -w 3`. Verified a failed scenario attaches the log with the token masked.
- Using it together with `@bddr/playwright` / `@bddr/selenium` in one scenario: documented, not yet exercised in a showcase.

### 2026-11-15: mixed UI + API scenarios (Playwright showcase)

- Showcase now uses both plugins: `@bddr/playwright` (`page`, `context`, `newContext`, `expect`) and `@bddr/axios` (`api`).
  `features/mixed/ui-and-api.feature` (8 scenarios, group `mixed`): API data -> UI (post title becomes a TodoMVC item),
  API vs browser status-code pages, basic auth in both (API `auth`, browser `httpCredentials` via `newContext`), browser
  login cookies handed to an API call. All pass on real Chromium; full showcase 139 scenarios / 569 steps.

### 2026-11-15: documentation site theme (`website/`)

- Static HTML, no build: `index.html` (landing; hero is a worker-lane schedule of the showcase run, HTML/CSS),
  `docs/getting-started.html` (requirements for macOS/Windows/Linux, install from the clone, first project, plugins,
  Windows notes, troubleshooting), `docs/components.html` (every component with markup), `docs/_template.html`.
- `assets/css/theme.css` (tokens, light/dark, layout, components), `assets/js/site.js` (theme toggle, sidebar from
  `assets/js/nav.js`, TOC, anchors, syntax colours, copy, tabs synced by group), IBM Plex fonts self-hosted (OFL).
- Image placeholders: `figure.placeholder` `data-kind="ai"` (prompt to generate) or `"screenshot"` (what to capture).
- Verified: pages render without script errors in headless Chromium (light, dark, mobile); the getting-started project
  and its axios example were built from the page's own code blocks and pass. Screenshots in `website/.preview/` (gitignored).
- Facts used: Playwright needs Node 20/22/24, macOS 14+, Windows 11+/Server 2019+/WSL (playwright.dev); installed
  selenium-webdriver declares Node ^22.23.4 || ^24.22.1 || >=26.12.1. Windows not yet verified by bddr's own runs (stated on the page).
- Next: write the planned pages listed in nav.js (ready: false), generate images from the prompts.

### 2026-11-15: documentation site, all planned pages written (`website/`)

- 36 pages written in `website/src/*.page` and generated to `website/docs/*.html` by `website/tools/build-pages.mjs`
  (it also flips `ready: true` in `assets/js/nav.js`). Sidebar now has no planned-only pages left.
  - Introduction: why-bddr, first-project, from-cucumber (plus the hand-written getting-started).
  - Writing tests: feature-files, steps, parameter-types, data-tables, data-files, hooks, fixtures, class-steps.
  - Running: cli, configuration, profiles, tags, debugging.
  - Orchestration: groups, dependencies, serial-features, locks, retries, process-pool, sharding.
  - Reports: reporters, html-report, living-docs.
  - Plugins: plugins, playwright, selenium, axios, mixed, writing-plugins.
  - Reference: reference-cli, reference-config, reference-api, reference-events.
- Sources of truth used: `--help` output, `docs/STATUS.md`, `docs/IMPLEMENTATION.md`, `docs/FIXTURES.md`, `docs/SERIAL-FEATURES.md`,
  the plugin READMEs and `packages/*/src` types. The first-project page was run in `~/code/tut-first` (7 scenarios, plan output pasted).
- Checks run: internal links and anchors (only the markup sample in components.html points at a missing image), every page loads
  in Chromium with no console errors and no horizontal overflow at 1280 and 390 px.
- Image placeholders (AI prompt or "capture yourself") are still to be filled by the owner. List them with
  `grep -rho 'Save as <code>assets/img/[^<]*' website/docs | sort -u`.
- Not verified: Windows runs of bddr itself; the GitHub Actions example in sharding.html was not run; Chrome/Edge/Safari/Grid for
  Selenium; examples in pages that call public sites were not re-run (they come from the showcases, which passed earlier).
- Page claims that came from docs and not from a run: group `mode: 'exclusive'` semantics, `--inspect` attach steps, `bddr docs`
  defaults, `messages` reporter limits. Re-check these if behaviour changes.
- Next: owner fills images; optionally write `bddr migrate` codemod (the from-cucumber page says none exists); mark "Not on npm yet"
  wording in getting-started, plugins and sharding when packages are published.


### 2026-11-22: feature images and Architecture page
- `website/tools/feature-images.mjs` + `render-images.mjs` make 10 feature explainer images (`website/assets/img/features/`, one per unique feature: bddr vs Cucumber.js alone). Left-card Cucumber.js claims still need checking against the target version.
- New Introduction page **Architecture** (`website/src/architecture.page`, last item in the Introduction nav): big-picture image (`assets/img/architecture.svg`), packages, life of a run, worker processes (`assets/img/process-pool.svg`), plugins and fixture scopes, why it is built this way.
- Three inline SVG diagrams (packages, run pipeline, fixture scopes) are generated by `website/tools/arch-diagrams.mjs` into `website/src/diagrams/*.html` and inlined with `<include src="diagrams/x.html"/>` (new in `build-pages.mjs`). They use the theme CSS variables (`.diagram`, `.d-*` classes at the end of `theme.css`), so dark mode works. Regenerate: `node tools/arch-diagrams.mjs && node tools/build-pages.mjs architecture`.
- The landing page "How the pieces fit" placeholder and the process-pool page placeholder now use the two SVGs. Fixed the arrow that struck through "(.feature)" in `architecture.svg`.
- Not yet done: feature images are not placed on the landing page or a "Why bddr" gallery; nothing from this entry is committed.
- LinkedIn post image: `website/social/linkedin-intro.html` renders to `linkedin-intro.png` (1080x1350, 2x) with `node tools/render-social.mjs` (needs Playwright in the running project). Shows the intro line, the architecture overview and six headline features. Uncommitted.

### 2026-11-22: renamed bddx to bddr
- Global rename (see the new ADR in DECISIONS.md): 287 text files, 17 files/dirs renamed (`bddx.config.ts` to `bddr.config.ts`, `why-bddx` page), `node_modules/@bddx` scope and `.bin/bddx` re-linked to `@bddr`, `dist/` rebuilt (core, runtime, reporters, cli and the three plugins).
- Verified: `npm run typecheck` clean; `vitest run` 235/236 (the one failure, `watch.test.ts`, only fails on its temp-dir cleanup because this sandbox forbids deleting files; run it on the Mac); `example`, `example:orchestration`, `example:orchestration:process`, `example:resilience` all pass. The live `playwright-showcase` and `selenium-showcase` were NOT run.
- Regenerated: 10 feature images, the LinkedIn image, the architecture diagrams, and all 37 docs pages.
- On the Mac after pulling: `rm -rf node_modules */node_modules examples/*/node_modules plugins/*/node_modules && npm install`, then `npm run build` and `npm run build` in each plugin. Env vars are now `BDDR_*`, history folder `.bddr/` (old `.bddx/` can be deleted).
- Still shows the old name (pixels, cannot be regenerated here): `website/assets/img/first-run-terminal.png`, `groups-plan.png`, `debug-prompt.png`, `first-project-report.png` (and its duplicate `data-driven-report.png`). Retake them with `npx bddr ...`.
- GitHub repo is now https://github.com/afsarali273/bddr (public, created by the owner). `origin` was updated to `git@github.com:afsarali273/bddr.git`; GitHub links and clone/install paths in the website and docs now say `bddr` (`../bddr/plugins/...`). Not pushed yet: the repo's README on GitHub still says bddx until the next push.
- Not renamed: the local folder `BDD_Framework`.
- Not checked: npm scope `@bddr`, domains, trademarks.

### 2026-11-23: release preparation for v0.1
- MIT `LICENSE`; npm metadata (license, repository, homepage, keywords, publishConfig) on all seven packages; short READMEs for core, runtime, reporters and cli.
- A bare package `packages/bddr` (`npm i -D bddr`) was built and tested, but npm rejected the name as too similar to existing packages (bser, budo, add, fdir), so it is marked private and not published. Users install `@bddr/cli`; `npx bddr` works after install. A name appeal to npm support is possible later.
- `.github/workflows/ci.yml` (verify on Node 20 and 22) and `release.yml` (publish on a `v*` tag, dependency order, provenance; uses npm Trusted Publishing, so no token: create the `@bddr` npm org, publish 0.1.0 of each package by hand once, then add the trusted publisher (repo `afsarali273/bddr`, workflow `release.yml`) on each package).
- `bddr migrate [dir] [--write]`: rewrites `@bddx/*`, `BDDX_*`, `bddx.config`, `.bddx` and renames the config file and history folder (`cli/src/migrate.ts`, 2 tests).
- Fixes: `AfterWorker` no longer runs after a failed `BeforeWorker` or `BeforeAll` (inline and process pools, tests added); `--shard` warns that `@exclusive` only holds inside one shard; `bddr docs` falls back to `reports/events.ndjson` when there is no `--results` and no history.
- Verified: typecheck clean, 240 of 240 tests, offline examples pass.
- Still to do for the release: create the `@bddr` npm org, retake the screenshots that show bddx, run the live showcases, then tag `v0.1.0` and remove the "Not on npm yet" notes.
- 2026-11-23: the seven `@bddr/*` packages 0.1.0 are live on npm (each also has a `0.0.0-stage` placeholder version from the first setup). Checked a clean install from the registry. Docs rewritten to `npm i` (Getting started has no clone or build step any more; the "Not on npm yet" notes are gone). Open: Trusted Publisher on each package; retake the bddx screenshots; run the live showcases.
- 2026-11-23: audit of the published 0.1.0 packages. Tarballs clean (no secrets, no local paths, README and LICENSE in each, correct metadata); a clean install from the registry loads all plugins and runs a scenario; docs links fine. Finding: `npm audit` reported 9 moderate issues in every fresh install, all from exceljs -> uuid 8 (the repo's `overrides` do not reach consumers). Fix (ADR-027): exceljs is now an optional peer dependency of `@bddr/core`; `.xlsx` files need `npm i -D exceljs`, with a clear error otherwise. All packages bumped to 0.1.1 (exact internal pins), clean-copy run: 240 of 240 tests, `npm audit` 0 vulnerabilities. Needs a 0.1.1 publish. Note for the Mac and the sandbox: `node_modules` is shared, and `npm ci` on one platform leaves the other without native bindings (vitest/esbuild), so run `npm ci` again after switching.

### 2026-11-23: TypeScript-side leftovers and a CI fix (before starting the ports)
- **CI was failing** on `b6da7e0` and `5244bb4` (step "Typecheck, tests and the offline examples"). Cause: `tsconfig.test.json` excluded `examples/playwright-showcase` but not `examples/selenium-showcase`, which needs its own installed plugin typings; it passed on the Mac only because that folder has its own `node_modules`. Fixed by excluding it too. Verified with a CI-faithful run: fresh copy, no plugin builds, `npm ci`, `npm run build`, `npm run verify` exits 0.
- **CCK gate** (`core/test/cck.test.ts`): parses all 49 features of the official `@cucumber/compatibility-kit` (new dev dependency, v31) with no errors; scenario counts equal the pickle counts in the kit's reference message streams.
- **Phase 2 gate** (`core/test/data-parity.test.ts`): one outline from inline Examples, CSV and XLSX gives identical scenarios and step text, including commas, quotes, unicode, decimals and empty cells.
- **`bddr steps [--json]`** (`cli/src/catalogue.ts`, ADR-028): the step catalogue (steps, hooks, fixtures; pattern, kind, tags, `file:line`). Absolute paths are kept out (auto-generated hook names embedded them; found by testing). This is what the VS Code extension and the Java and Python ports will read. 5 tests plus a fixture project.
- **`waitedForMs`** on the first `scenarioStarted`: the scheduler records when a node became ready and passes the wait to the executor (and over the pool protocol). 5 tests (lock, free worker, dependency wait not counted, retries carry none, process pool).
- Verified in a clean copy: 302 of 302 tests (was 240), typecheck clean, `verify` passes. Left on the TypeScript side: `@requires:<file>`, text-defined composite steps, and the Phase 6 items.
- **`@requires:<file.feature>[:soft]`** (`core/src/plan/planner.ts`): every scenario of the tagged feature, rule or scenario waits for every scenario of the named file (skipped when one fails, unless `:soft`); the file is pulled in when only the dependent is selected. Path resolution: relative to the tagged file, then the project root, then a unique path ending. Missing, ambiguous and self references are plan errors; cycles are reported. `bddr validate` knows the tag. 7 planner tests and 3 CLI tests (fixture `requires-project`). Dependencies and Tags pages updated.

### 2026-11-24: dependency mapping test matrix
- New tests (151, total 462): `core/test/plan-corners.test.ts` (86), `runtime/test/dependency-matrix.test.ts` (50), `runtime/test/pool.test.ts` (+4), `cli/test/dependencies-e2e.test.ts` (11, real CLI, inline vs real worker processes, fixture projects `deps-project` and `dup-id-project`). Map of what is covered and the behaviours pinned: [DEPENDENCY-TESTS.md](DEPENDENCY-TESTS.md).
- Bug found and fixed: the same `@id` in two files was accepted by the planner (only `bddr validate` caught it), so one node overwrote the other; it is now a plan error ("Scenario id ... is duplicated at ..."), reported once by `validate`.
- Mutation check: 10 injected bugs in planner, scheduler and sharding, all caught. Three repeated runs of the core and runtime suites gave identical results.

### 2026-11-28: dropped `bddx` everywhere it mattered; removed `bddr migrate`
- Audited the whole repo (excluding `node_modules`/`.git`/`dist`) for "bddx": only legitimate historical mentions were left
  (ADR-026, the session log, and the `bddr migrate` codemod itself).
- Pointed the two showcase examples (`playwright-showcase`, `selenium-showcase`) at the published `@bddr/*` npm packages
  (`^0.1.1`) instead of `file:` links to the monorepo; reinstalled and verified `build` + `validate` pass against them.
- Removed `bddr migrate`: the bddx-to-bddr migration is long done and no bddx-era projects remain to convert. Deleted
  `cli/src/migrate.ts` and its test, the CLI wiring (`main.ts`), the `--write` option, the `index.ts` export, and the
  `website/src/reference-cli.page` row. Verified: typecheck clean, 460 of 460 tests (run from the `$HOME/work` mirror —
  the cloud sandbox's own `node_modules` has macOS native bindings and can't run vitest directly), `bddr --help` no
  longer lists `migrate`.
- Fixed two stale "not on npm yet" notes (`why-bddr.page`, `sharding.page`) now that all seven packages are published
  via Trusted Publishing (0.1.1).
- Still showing "bddx" on screen (pixels, not text — can't fix from the sandbox, no root to install headless Chromium's
  missing shared libs): `first-run-terminal.png`, `debug-prompt.png`, `first-project-report.png`, `data-driven-report.png`.
  Retake with `npx bddr run` / `npx bddr run --debug` on the Mac.

### 2026-11-28: projects (one run, several configurations)
- Design and decision: `docs/design/projects.md`, ADR-029. The core owns projects and never reads browser settings;
  plugins read `use.<plugin name>` through the new `projectOptions()` helper in `@bddr/runtime`.
- Core: `ProjectSpec`/`PlanProject` types, `buildPlan` copies scenarios per project (`buildProjectsPlan` in
  `core/src/plan/planner.ts`), `projectScenarioId`/`splitProjectId`/`isValidProjectName`, plan text/mermaid/JSON and
  `--explain` show projects. Events: optional `project` fields and `planReady.projects` (additive, schema v1).
- Runtime: per-project feature/rule scopes, group hooks by base name, per-project params, `ctx.project`,
  `ctx.scenario.project/baseId`, worker fixtures per project, `ctx.from` resolves in the caller's project.
- CLI: `projects` config option, `--project` (names/globs, dependency projects pulled in), `--matrix`, `--set
  projects.<name>.x`, `-D` override warning, `--rerun-failed`/`--shard` on copy ids, `list` per copy, validate reports
  project config errors, warning for `use` keys that match no plugin (`cli/src/projects.ts`).
- Reports: console `[project]`, JUnit suite per feature and project, HTML Projects card + selector + badges, stats lists
  show the project.
- Plugins: Playwright, Selenium and axios merge `use.<name>` per project (one browser per project per worker).
- Tests: core 14, runtime 5, CLI end to end 7 (fixture `projects-project`, inline and process pools), conformance
  `projects.feature` (new vocabulary step `I record the param {string}`), plugin tests +1 each. 487 tests, verify green.
- Docs site: new page Projects (Orchestration), CLI and config reference rows, sections on the Playwright, Selenium and
  axios pages.
- Not done: per-project workers/retry/timeouts, teardown projects, project separation in Cucumber Messages and living
  docs; the showcases do not use projects yet.

### 2026-11-28: plugin examples moved to examples/; projects examples
- `plugins/{playwright,selenium,axios}/example` moved (git mv) to `examples/playwright-offline`, `examples/selenium-offline`,
  `examples/axios-offline`. Each is now a standalone project on the npm packages (`^0.1.1`) with its own package.json,
  tsconfig, .gitignore and README. Checked from npm: typecheck and `validate` clean for all three; axios-offline (6/6)
  and the playwright-offline `@api` scenarios ran green; the browser scenarios need a machine with browsers.
- New `examples/playwright-projects` (setup, api, chromium, firefox, mobile = Pixel 7 de-DE) and
  `examples/selenium-projects` (setup, chrome, firefox, chrome-narrow), offline, on the repo packages via `file:` links
  until 0.2.0 is published. Plan/validate clean; setup and api projects ran green here; UI projects not run (no browsers
  in the sandbox).
- Planner: with projects, configured groups with no members in a project are no longer copied (cleaner `bddr plan`).
- Plugin READMEs, website pages (Playwright, Selenium, axios, Projects), FIXTURES.md and root `tsconfig.test.json`
  (excludes the standalone examples) updated.

### 2026-11-28: complete live feature verification
- Added [FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md), an evidence-backed audit of the core, plugin, offline,
  project and live showcase examples, with exact commands, counts, environment details and remaining gaps.
- Root verification remains green: 487 tests. Playwright plugin 18/18, Selenium plugin 13/13, axios offline 6/6,
  Playwright offline 6/6, and Playwright showcase 139/139 scenarios (569/569 steps; one intentional retry recovered).
- Rebuilt the local Playwright and Selenium plugin packages before testing project examples. Playwright projects passed
  18/18, Firefox selection 6/6, matrix 16/16, process-pool project 6/6 and mobile `--no-deps` 5/5. Selenium Firefox
  projects passed 7/7; Chrome projects are blocked by local ChromeDriver 140 versus Chrome 158.
- Selenium showcase validation passed and Firefox smoke passed 5/5; its 33 Chrome scenarios are environment-blocked by
  the same driver mismatch.
- Finding: the npm 0.1.1 plugin `dist` artifacts used by a clean consumer install do not yet contain the new
  project-aware `projectOptions()` integration. Publish rebuilt plugin artifacts before calling project support
  consumer-ready. Remaining design gaps are per-project workers/retry/timeouts, teardown projects, and project-aware
  Cucumber Messages/living docs.

### 2026-11-28: remote browsers and cloud capabilities

- Added Selenium's opt-in `capabilityMode: 'passthrough'` and Playwright `cdpOptions` for remote authentication and
  connection settings. Both work in plugin defaults and `projects[].use`; existing local launch defaults remain compatible.
- Checked provider capability serialization with the real Selenium client against a loopback endpoint. Verified Firefox
  and Chrome through a local Grid 4.39.0, Playwright WebSocket and CDP against real Chromium, and Playwright's experimental
  Chrome launch via the same Grid. Public cloud account features remain unverified.
- Re-ran the Selenium Chrome and Chrome-narrow projects through Grid with ChromeDriver 158. All 13 scenarios and 33 steps passed.
- Root verification passed (487 tests), along with Playwright (18 tests) and Selenium (14 tests).
  See [REMOTE-BROWSERS.md](REMOTE-BROWSERS.md), [FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md#remote-browser-verification)
  and ADR-030.

### 2026-11-28: illustrated remote browser documentation

- Added the Remote browsers page under Plugins, linked from Playwright, Selenium and Projects. It includes Grid and
  WebSocket walkthroughs, capability and CDP configuration, a generated illustration, and a screenshot from the actual Grid report.
- Captured the Selenium Grid run with 13 scenarios and 33 steps and re-ran the documented Playwright WebSocket command
  with 6 scenarios and 17 steps. Checked the generated page and links in Chromium at desktop and mobile widths.
- `npm run verify` passed all 487 core tests and the built-in examples.

### 2026-11-29: complete remote browser configuration examples

- Matched the Selenium and Playwright multi-project examples across the website and Markdown guide. The page also
  includes complete plugin-only WebDriver, WebSocket and CDP configs for a single endpoint.
- Ran the documented configurations with a local WebDriver test endpoint, a real Playwright browser server and
  Chromium CDP. Verified the single-target tabs on mobile. `npm run verify` passed all 487 core tests.

### 2026-11-29: BrowserStack and LambdaTest cloud examples

- Added complete Playwright configs for BrowserStack and LambdaTest (TestMu AI) to the Remote browsers page, with a
  shared SauceDemo feature and step, provider capability and credential settings, CLI commands, and HTML report paths.
- Checked both endpoint formats with dummy credentials. The shared scenario passed through a local WebSocket browser
  for both configs. Verified the docs tabs and link on desktop and mobile. Live cloud accounts remain unverified.
- `npm run verify` passed all 487 core tests and the built-in examples.

### 2026-11-29: profiles and projects walkthrough

- Cross-linked the existing Profiles and Projects pages, documented the config merge behavior, and added a worked
  example using `smoke` and `ci` profiles in `examples/playwright-projects`.
- Verified the smoke command on Chromium and Firefox (3 scenarios, 10 steps, HTML report) and the Firefox CI command
  (6 scenarios, 17 steps, JUnit report). The default Playwright example still passes all 18 scenarios and 52 steps.
- Checked the docs links at desktop and mobile widths. Root verification passed all 487 core tests.

### 2026-11-29: serial project batches and groups

- Changed project runs to serial batches by default, preserving parallel scenario and group scheduling within each
  batch. Added `projectMode: 'parallel'` and a one-run `--set projectMode=parallel` override. The plan shows the mode
  and batch order. Independent projects continue after failure unless a run-wide stop is in effect.
- Preserved project dependencies and group retry ordering. Process-pool worker affinity now distinguishes each
  project's serial feature or rule. Updated conformance coverage and ADR-031.
- Added the groups-with-projects walkthrough, including per-browser setup and shared setup. The orchestration example
  stores orders per project so reports stay independent. Both modes passed all 18 orchestration scenarios.
- Verified Playwright default and opt-in smoke runs, the full 18-scenario example, and a parallel process-pool journey.
  Event traces confirmed checkout concurrency within a project and the shared payments lock across projects.
  Root verification passed all 492 core tests.

### 2026-11-29: runnable fixture cookbook

- Expanded the Fixtures page with complete code for worker and scenario fixtures, retry isolation, cleanup artifacts,
  a serial feature fixture with `afterScenario`, Playwright page-object injection, API requests and a shared page.
  The docs builder reads the full files from the examples to keep published code in sync.
- `examples/fixtures` passed 4/4 inline, 4/4 under the process pool, and 8/8 across two projects. Checked the failed cart
  and draft attachments in the event streams. `examples/playwright-offline` passed 6/6.
- Verified the API-only scenarios with no browser binaries available, checked all code blocks and tabs on desktop and
  mobile, and passed `npm run verify` (492 core tests).

### 2026-11-29: VS Code extension preview

- Added the staged TypeScript, Java and Python [extension plan](design/vscode.md) and a runnable preview in
  `extensions/vscode`. It offers tag help, step suggestions, glue navigation, run settings and suite/feature/scenario execution.
- `bddr steps --json --bindings <file>` resolves outline rows, scoped steps and decorated glue from the runtime registry.
  Fixed source locations for project paths containing spaces.
- The real VS Code host ran one selected scenario, one feature and the 13-scenario offline suite. Its Node debugger
  hit the TypeScript method breakpoint. Root verification passed 496 tests. Next is event-backed Test Explorer integration.

### 2026-11-29: VS Code 0.2.0

Test Explorer, named configurations and the language server landed. The macOS host exercised two project copies, individual outline rows, retry, skip, cancellation, Markdown and French unsaved edits. Three screenshots are in the extension guide. Native-port end-to-end checks await the Java and Python runtimes.

### 2026-11-29: trace dependencies in the HTML report

Execution → Dependencies now shows prerequisites, dependents, edge origins and group member results. Browser checks covered the checkout → reports soft dependency, reverse traversal, and opening the login result on mobile. Earlier event files can omit edge origins and group failure policies.

### 2026-11-29: sandbox live-testing round, 4 fixes

Ran every feature area one by one in a separate cloud sandbox with real Chrome/Playwright, live network, and no mocks
(73 checks, 120 CLI runs, 647 scenarios, 1,570 steps — all passed). Found and fixed 4 real issues, folded into
[FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md#sandbox-live-testing-round-cloud-sandbox-with-real-chromeplaywright-2026-11-29):
`{{i}}`/`{{n}}` outside quotes now matches typed step parameters (`hasIterationPlaceholder`/`substituteIteration` in the
executor and `validate`); the console reporter no longer prints `PASSED` when a run has spec parse errors; the
Selenium showcase's keypress and cart-fill scenarios were intermittently flaky (form-submitting Enter key, and Chrome's
password-manager dialog stealing a click after login); the latter is now fixed at the plugin level — `@bddr/selenium`
defaults Chrome/Edge `prefs` to disable the password manager and leak-detection dialog (your own prefs still win).
`npm run verify`: 501/501. Playwright 18/18, Selenium 15/15 (new prefs-default test), axios 10/10. Two gaps were left
open as owner decisions rather than fixed: `bddr validate` doesn't respect a run's tag filter, and an empty shard
writes no events file (pre-existing, documented).

### 2026-11-29: Gherkin diagnostics coexistence

- The showcase's DummyJSON products feature validates with zero bddr errors. Cucumber's independent source scanner
  also attached to the feature and used different glue discovery rules.
- Added a folder-scoped command to select bddr Gherkin, including already open documents. Applied the association
  to playwright-showcase. Added comment, quote and folding configuration to the owned Gherkin language.
- Native Gherkin parsing continues to use Cucumber libraries. Runtime matching remains authoritative for editor diagnostics.

- Coexistence host checks passed with Cucumber 1.12.1 installed. Multi-root workspaces use a folder-specific absolute glob in workspace settings because VS Code restricts files.associations to workspace scope. Root verification passed 501 tests.

### 2026-11-29: VS Code HTML user guide

- Added website/docs/vscode.html with installation, CLI compatibility, offline examples, navigation, tags, Test Explorer, named configurations, debugging, reports and troubleshooting. Linked it in the site sidebar and extension README.
- Captured five real VS Code views in an isolated host and highlighted controls with HTML overlays. Verified desktop/mobile layout and local links. Root verification passed 501 tests; the host exercised Cucumber coexistence and run/debug workflows.

### 2026-11-29: bddr Gherkin colors and complete step links

- Added separate scopes for headings, titles, tags, step keywords, strings, placeholders and tables. Dark and light theme defaults style only bddr Gherkin.
- Definition links now carry the full original source step range, preserving outline placeholder widths and excluding inline execution tags.

- Packaged and installed 0.2.2. Verified full origin ranges for regular and outline steps through the extension host. Captured the colored editor and navigation interaction. Root verification passed 501 tests.

### 2026-11-29: feature file icon

Added teal document/check icons for bddr Gherkin in light and dark themes. The language contribution supplies them to Explorer and editor tabs through VS Code's language-icon fallback mechanism.

- Updated the HTML guide to 0.2.3 with colors, complete step links, icons and language-association precedence. Verified the contributed file icon in the real extension host.

### 2026-11-29: run buttons at Feature and Scenario Outline level, not just Example rows

The VS Code Test Explorer only gave the gutter run button to each generated scenario instance: a plain `Scenario:`
got one at its own line, but a `Scenario Outline:` only got buttons on its individual `Examples:` rows — never at
the outline's own header — and `Feature:` never got one at all. `bddr plan --plan-format json` now carries each
node's `declarationLine` (the `Scenario:`/`Scenario Outline:` line) and `featureLine` (the `Feature:` line)
alongside the existing `line` (an Example row's own line). The explorer nests each Scenario Outline's example
rows one level under a new item positioned at the outline's header, and the feature item itself now gets a range
too, so all three levels are independently runnable from the gutter. `npm run verify` passed (501 tests) and the
extension still builds and bundles cleanly.

### 2026-11-29: the two open verification findings, resolved

`bddr validate` now reports a broken step in a scenario that the run's filters exclude (e.g. `@wip`) as a warning, not
an error, so `examples/basic` validates clean. An empty `--shard` still exits 0 and now writes an empty, valid `ndjson`
events file, so merging per-shard files with `bddr report` needs no special case. Tests added; Sharding page updated.

### 2026-11-29: complete e2e validation, cross-feature edge cases

`feature-check/` (the live harness) moved into the repo and gained 46 cross-feature checks (projects × profiles ×
dependencies × groups × `@serial` × locks × retries × shards × rerun × pools × signals × odd input). It found and fixed
seven bugs: Ctrl+C crash with the process pool, no SIGTERM handling (now exit 143), silent `--timeout abc` and
`--set retry=...`, stack trace for an unknown reporter, a duplicate explicit `@id` in one file silently renamed, and a
vague `ctx.from()` error across projects. 507 tests green; harness 112 passed, 7 browser/network checks skipped
off-cloud. Details in docs/FEATURE-VERIFICATION.md.

## 2026-11-29: release 0.2.0
- Published all seven `@bddr/*` packages at 0.2.0 (projects, serial features, remote browsers, step catalogue, Ctrl+C and SIGTERM handling,
  validation fixes). The `v0.2.0` tag run of `release.yml` failed partway, so the remaining packages were published from a local machine
  with `scripts/publish-all.sh`; Trusted Publisher entries must exist for every package before the next tag release.
- Added `CHANGELOG.md`, `docs/TESTING.md` and `docs/RELEASING.md`; conformance grew from 10 to 18 features.
- Examples now depend on `^0.2.0` and their lockfiles were regenerated.
- 0.2.1 published (same day): sharded runs no longer write run history, so shards of one pipeline always plan the same split;
  `bddr report --save-history` records the merged run. Added `examples/ci`, and the docs pages Running in CI, Troubleshooting,
  Release notes and Testing bddr itself. Final validation: 518 tests, feature-check 112 passed, live browser checks passed.

