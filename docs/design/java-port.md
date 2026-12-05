# Java port: plan

Status: **agreed direction** (owner decisions 2026-12-06, section 9). Phase 7 in [ROADMAP.md](../ROADMAP.md).

## 1. Goal

A Java engine that a Java team adopts without Node.js, and that behaves exactly like the TypeScript runner:

- passes the 42 contracts in [`conformance/`](../../conformance) **unchanged**;
- reads the same configuration (JSON or YAML) and writes the same NDJSON event stream (schema v1), so `bddr report`,
  run history, `--rerun-failed`, sharding and the VS Code extension work with Java projects;
- ships **its own `bddr` command-line runner**, like the TypeScript one, with no dependency on JUnit or any other test
  framework, so the existing VS Code extension drives Java projects the same way it drives TypeScript ones;
- feels like Java: annotations, constructor injection, typed parameters.

IntelliJ IDEA support comes after the first release (section 5). Out of scope for the first release: living docs,
watch and debug modes, `bddr history` (Node users already have it from the same events).

## 2. Architecture decision

**A native JVM runner with its own CLI** (owner decision). Parser, planner, scheduler, executor and reporters are in
Java; nothing needs Node.js, and nothing runs through JUnit. The duplicated part is the planner, scheduler and executor,
and those are pinned down by tests that both engines run (section 7).

Rejected: a JVM step host driven by the Node runner (every Java run would need Node), and a JUnit Platform engine as the
main entry point (bddr's scheduling rules do not fit JUnit's execution model, and the VS Code extension already speaks
bddr's own CLI).

**Reused as-is:** Cucumber's official JVM libraries for Gherkin parsing, Cucumber Expressions and tag expressions (the
TypeScript engine already uses the same libraries behind adapters, ADR-014); the event schema; the conformance features
and expected results; the config schema; the report merge, history and VS Code tooling, which read events.

## 3. Repository and modules

A `java/` folder in this monorepo, one **Maven** multi-module build (owner decision):

| Module (Maven artifact) | Contents | TypeScript counterpart |
| --- | --- | --- |
| `bddr-core` | Spec model, Gherkin adapter, stable ids, tags, selection, data loaders, planner, shard planning, event model, config model | `@bddr/core` |
| `bddr-runtime` | Annotations, step registry, expressions, parameter types, data tables, hooks, context and stores, exports, fixtures, DI, executor, scheduler, worker pools, retries, time budgets, logging, soft assertions | `@bddr/runtime` |
| `bddr-reporters` | Console, NDJSON, JUnit XML, Cucumber JSON, HTML (section 6) | `@bddr/reporters` |
| `bddr-cli` | The `bddr` command: `run`, `plan`, `validate`, `list`, `steps --json`, `snippets`, `report`; shipped as an executable jar and a launcher script | `@bddr/cli` |
| `bddr-maven-plugin` | `mvn bddr:run`, `bddr:plan`, `bddr:validate` with the project's test classpath, so teams need no separate install | (new) |
| `bddr-playwright`, `bddr-selenium`, `bddr-http` | Fixtures for Playwright Java, Selenium WebDriver (with Grid), and an HTTP client with a request log | the three plugins |

Group id: `io.github.afsarali273` (Maven Central's verified-namespace rule for GitHub users), to be confirmed.

### The editor contract

The VS Code extension already supports a non-TypeScript runner through its `runtime.language` and `runtime.command`
settings. The Java CLI must answer exactly what the extension asks:

| The extension runs | It expects |
| --- | --- |
| `steps --json [--bindings <file>] [--stdin]` | Every step, hook and fixture with `file:line` (catalogue schema v1), and bindings for one feature file |
| `plan --plan-format json` (with `--config`, `--profile`, `--project`, `--tags`) | The plan JSON (frozen in J0) |
| `validate` | Problems as text, exit codes 0 / 2 |
| `run … --scenario-id <id> -f ndjson:<file>` (also a `file:line` target, `--workers`, `--debug`) | Events v1 in the file; the extension reads `scenarioFinished` |

A conformance test for this contract (the same commands against a fixture project, compared with the TypeScript
output) runs in CI, so the extension keeps working with both runners.

## 4. How the TypeScript model maps to Java

| TypeScript | Java |
| --- | --- |
| `Given('I add {int} {string}', (ctx, qty, name) => …)` | `@Given("I add {int} {string}") void add(int qty, String name)`; `StepContext ctx` may be any parameter |
| `@Steps()` classes with `static inject = [Wallet]` | Constructor injection, one instance per scenario, from a small built-in container; adapters for Spring and Guice later |
| `Before({ tags: '@ui' }, fn)`, `BeforeFeature`, `BeforeRule`, `BeforeGroup`, `BeforeWorker`, `BeforeAll` | `@Before(tags = "@ui")`, `@BeforeFeature`, `@BeforeRule`, `@BeforeGroup`, `@BeforeWorker`, `@BeforeAll` (static), with `order` |
| `ctx.state`, `ctx.feature`, `ctx.run`, `ctx.groups` stores | `ctx.state()`, `ctx.feature()`, `ctx.run()`, `ctx.group(name)`: typed key stores |
| `ctx.export(k, v)` / `ctx.from(id).get(k)` | `ctx.export(k, v)` / `ctx.from(id).get(k, Type.class)`; values must be serialisable (same rule as the TypeScript process pool) |
| `defineParameterType({ name, regexp, transformer })` | `@ParameterType(name = "money", value = "\\d+\\.\\d{2}") Money money(String s)` |
| `DataTable` `.hashes()` `.rowsHash()` `.raw()` | `DataTable` with `asMaps()`, `rowsHash()`, `raw()`, and `asList(Pojo.class)` |
| `ctx.soft.check(...)` | `ctx.soft().check(...)`, plus an AssertJ `SoftAssertions` bridge |
| `ctx.pending()`, `ctx.skip(reason)` | `throw new PendingException()`, `ctx.skip(reason)` |
| Async steps and `ctx.signal` | Synchronous steps; the runner interrupts the worker thread at a time budget and on Ctrl+C or SIGTERM; `ctx.cancelled()` lets long steps stop early |
| Workers = async slots | Worker slots on an `ExecutorService`; virtual threads when the JVM has them |
| `bddr.config.ts` | `bddr.yaml` or `bddr.json` (same schema), plus `bddr.*` keys in `junit-platform.properties` and `-D` overrides; profiles and `--set` work the same |

## 5. Running in IDEs and builds

- **CLI first:** `bddr run`, the Maven plugin (`mvn bddr:run`, which builds the classpath from the project), and the
  VS Code extension through the editor contract.
- **Classpath:** steps are found by scanning packages named in the config (`glue: ["com.acme.steps"]`); features from
  `src/test/resources/features` or any folder.
- **Workers:** the scheduler hands ready scenarios to worker slots on an `ExecutorService`. On Java 21 or newer the
  runner uses virtual threads; on Java 17 it uses a fixed platform-thread pool of `workers` size. Both give the same
  behaviour as the TypeScript inline pool. `pool: 'process'` maps to forked JVM workers with the same parent/worker
  protocol as the TypeScript process pool (ADR-021), added after the first release.
- **Debugging:** `bddr run --debug` starts one worker with `-agentlib:jdwp`, so VS Code and IntelliJ attach a debugger.
- **IntelliJ IDEA (after the first release):** a plugin that gives run icons on features and scenarios, the same editor
  contract as VS Code, and a results tree fed by the event stream. An optional JUnit Platform adapter may also be added
  then, only so tools that expect JUnit can launch bddr; it would delegate to the bddr runner, not replace it.

## 6. Reports

- Native in Java: console, NDJSON (events v1), JUnit XML, Cucumber JSON.
- **HTML:** today the TypeScript HTML report is rendered on the server side. Plan: turn it into a **report shell**, one
  static HTML file whose script renders from embedded events, published with `@bddr/reporters` and bundled into the jar.
  Every engine then writes the same report by embedding its events. Until that exists, Java users run
  `npx bddr report target/bddr/events.ndjson -f html:…` when they want HTML.

## 7. Keeping two engines identical

1. **Conformance:** a test in the Java build (bddr's own test suite, not a user dependency) runs every `conformance/features` contract through the engine with a Java
   implementation of the shared step vocabulary (`conformance/java/`), and compares with the same `expected.json`.
2. **Golden plans:** `bddr plan --plan-format json` output for a set of feature-and-config fixtures, generated by the
   TypeScript engine and checked into `conformance/plans/`; the Java planner must produce the same JSON.
3. **Golden events:** for single-worker runs, the event sequence from both engines must match after timestamps and run
   ids are removed.
4. **Frozen schemas:** JSON Schemas for config, plan and events in `schemas/`, validated in both test suites. This is
   the pending schema-freeze task, and it comes first.
5. CI runs the TypeScript and Java suites on every change; a change to a contract fails whichever engine lags.

## 8. Milestones

Each milestone ends with named contracts passing, so progress is measured, not estimated.

| # | Milestone | Exit criteria |
| --- | --- | --- |
| J0 | Contract freeze | `schemas/` for config, plan, events and the step catalogue, generated from the TypeScript types and checked in CI; golden plan fixtures; the editor-contract fixture; Java conformance harness spec; YAML config accepted by the TypeScript CLI too |
| J1 | Skeleton | `java/` Maven build in CI; spec model, Gherkin adapter, stable ids; snapshot published. Contracts: `stable-ids`, `duplicate-id`, `outlines`, `language` |
| J2 | Core runner | Registry, annotations, expressions, parameter types, tables, hooks, context, DI, statuses, soft assertions. Contracts: `statuses`, `ambiguous-strict`, `non-strict`, `arguments`, `data-tables`, `parameter-types`, `hooks`, `rule-backgrounds`, `hook-failures`, `feature-hook-failure`, `soft-assertions` |
| J3 | Planner and scheduler | Groups, dependencies, exports, locks, serial features, priority, selection, `@requires`, projects, plan errors, worker slots (virtual threads where available); golden plans match. Contracts: the 15 scheduling, dependency and project contracts |
| J4 | Resilience and data | Step and scenario retry, repeat, time budgets, quarantine, flaky, fail-fast; CSV, JSON, YAML, Excel loaders. **All 42 contracts pass** |
| J5 | CLI and reports | `bddr` CLI with the editor contract; Maven plugin; console, NDJSON, JUnit XML and Cucumber JSON; golden events match; the VS Code extension runs a Java example project |
| J6 | Plugins and HTML | Playwright, Selenium (with Grid) and HTTP plugins; the HTML report shell shared by both engines; `--shard`, `--rerun-failed` |
| J7 | First release | Java pages on the docs site; a showcase project; `0.1.0` on Maven Central |
| J8 | After the release | IntelliJ IDEA plugin; forked-JVM process pool; optional JUnit Platform adapter |

## 9. Decisions

Made by the owner on 2026-12-06:

1. **Architecture:** a native Java runner with its own CLI; no dependency on JUnit. VS Code works through the editor
   contract; IntelliJ support follows the first release.
2. **Java baseline:** Java 17, with virtual threads used when the runtime has them (Java 21+), and whatever else the
   JVM offers to match the TypeScript worker and parallel behaviour.
3. **Build tool:** Maven.
4. **Schema freeze:** JSON Schemas generated from the TypeScript types with a dev dependency, checked in CI for drift.

Still open (defaults apply unless the owner says otherwise):

5. **Maven coordinates:** `io.github.afsarali273:bddr-*`.
6. **Dependency injection:** built-in constructor injection first, Spring and Guice adapters later.

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| The engines drift apart | Conformance, golden plans and golden events in CI; contract changes go into `conformance/` first |
| Threads cannot be killed like promises | Time budgets interrupt the thread and fail the scenario; steps that ignore interrupts are reported, as the TypeScript inline pool already does; the forked-JVM pool can kill a stuck worker |
| The VS Code extension breaks for one runner | The editor-contract test runs the same commands against both CLIs in CI |
| Maven Central publishing setup | Do it in J1 with a snapshot release, not at the end |
| Feature parity questions from users | A parity table on the docs site, updated each milestone |
