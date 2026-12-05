# Java port: plan

Status: **draft for the owner's decisions** (section 9). Phase 7 in [ROADMAP.md](../ROADMAP.md).

## 1. Goal

A Java engine that a Java team adopts without Node.js, and that behaves exactly like the TypeScript runner:

- passes the 42 contracts in [`conformance/`](../../conformance) **unchanged**;
- reads the same configuration (JSON or YAML) and writes the same NDJSON event stream (schema v1), so `bddr report`,
  run history, `--rerun-failed`, sharding and the VS Code extension work with Java projects;
- runs on the **JUnit Platform**, so IntelliJ, Eclipse, VS Code Java, Maven Surefire and Gradle run it with no plugin;
- feels like Java: annotations, constructor injection, typed parameters.

Out of scope for the first release: a process pool (separate JVMs per worker), living docs, watch and debug modes,
`bddr history` (Node users already have it from the same events).

## 2. Architecture decision

| | A. Native JVM engine (recommended) | B. JVM step host driven by the Node runner |
| --- | --- | --- |
| What runs where | Parser, planner, scheduler, executor and reporters in Java | Node keeps the plan and scheduler; Java only executes steps over IPC (like the process pool) |
| Node.js needed | No | Yes, at every run |
| JUnit Platform, IDE, Surefire | Native | Awkward: the JVM is a child of Node |
| Behaviour parity | Re-implemented; held by conformance and golden tests | Automatic for scheduling; steps still Java |
| Effort | Large (the TypeScript core is about 12,000 lines) | Medium |

Option A is what Java teams expect. The plan below reuses everything that is language-neutral, so the duplicated part is
the planner, scheduler and executor, and those are pinned down by tests that both engines run.

**Reused as-is:** Cucumber's official JVM libraries for Gherkin parsing, Cucumber Expressions and tag expressions (the
TypeScript engine already uses the same libraries behind adapters, ADR-014); the event schema; the conformance features
and expected results; the config schema; the report merge, history and VS Code tooling, which read events.

## 3. Repository and modules

A `java/` folder in this monorepo, one Gradle build (Maven users consume the published jars normally):

| Module (Maven artifact) | Contents | TypeScript counterpart |
| --- | --- | --- |
| `bddr-core` | Spec model, Gherkin adapter, stable ids, tags, selection, data loaders, planner, shard planning, event model, config model | `@bddr/core` |
| `bddr-runtime` | Annotations, step registry, expressions, parameter types, data tables, hooks, context and stores, exports, fixtures, DI, executor, scheduler, retries, time budgets, logging, soft assertions | `@bddr/runtime` |
| `bddr-junit-platform-engine` | `TestEngine`: discovery to plan to test descriptors, execution reporting | (new) |
| `bddr-reporters` | Console, NDJSON, JUnit XML, Cucumber JSON, HTML (section 6) | `@bddr/reporters` |
| `bddr-cli` | Standalone launcher: `run`, `plan`, `validate`, `list`, `steps --json`, `snippets` | `@bddr/cli` |
| `bddr-playwright`, `bddr-selenium`, `bddr-http` | Fixtures for Playwright Java, Selenium WebDriver (with Grid), and an HTTP client with a request log | the three plugins |

Group id: `io.github.afsarali273` (Maven Central's verified-namespace rule for GitHub users), to be confirmed.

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
| Async steps and `ctx.signal` | Synchronous steps; the engine interrupts the thread at a time budget and on cancellation (JUnit 6 has a cancellation API) |
| Workers = async slots | Worker slots on an `ExecutorService`; virtual threads when the JVM has them |
| `bddr.config.ts` | `bddr.yaml` or `bddr.json` (same schema), plus `bddr.*` keys in `junit-platform.properties` and `-D` overrides; profiles and `--set` work the same |

## 5. JUnit Platform integration

- **Discovery:** feature files from the classpath (`src/test/resources/features`) or the file system; selectors for a
  directory, a file, a file position (so the IDE can run one scenario) and a unique id.
- **Descriptors:** feature, then scenario (outline rows and data rows as children); projects as an outer container.
  Ids follow the stable-id rules, so a scenario keeps its id across runs and engines.
- **Execution:** the engine runs **its own scheduler** (dependencies, locks, groups, `@exclusive`) and reports
  start and finish to JUnit as scenarios run. JUnit's own parallel executor cannot express these rules, so it is not used.
- **Results:** JUnit sees passed, failed, skipped (with reason) and aborted (pending, undefined). Flaky and quarantine are
  reported in bddr's own JUnit XML and events, as the TypeScript runner does.
- **Build tools:** Maven Surefire and Gradle (`useJUnitPlatform()`) run the engine directly. A Maven plugin and Gradle
  tasks are added only for the extra commands (`plan`, `validate`, `report`).

## 6. Reports

- Native in Java: console, NDJSON (events v1), JUnit XML, Cucumber JSON.
- **HTML:** today the TypeScript HTML report is rendered on the server side. Plan: turn it into a **report shell**, one
  static HTML file whose script renders from embedded events, published with `@bddr/reporters` and bundled into the jar.
  Every engine then writes the same report by embedding its events. Until that exists, Java users run
  `npx bddr report target/bddr/events.ndjson -f html:…` when they want HTML.

## 7. Keeping two engines identical

1. **Conformance:** a JUnit test in `java/` runs every `conformance/features` contract through the engine with a Java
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
| J0 | Contract freeze | `schemas/` for config, plan and events; golden plan fixtures; Java conformance harness spec; YAML config accepted by the TypeScript CLI too |
| J1 | Skeleton | `java/` Gradle build in CI; spec model, Gherkin adapter, stable ids. Contracts: `stable-ids`, `duplicate-id`, `outlines`, `language` |
| J2 | Core runner | Registry, annotations, expressions, parameter types, tables, hooks, context, DI, statuses, soft assertions. Contracts: `statuses`, `ambiguous-strict`, `non-strict`, `arguments`, `data-tables`, `parameter-types`, `hooks`, `rule-backgrounds`, `hook-failures`, `feature-hook-failure`, `soft-assertions` |
| J3 | Planner and scheduler | Groups, dependencies, exports, locks, serial features, priority, selection, `@requires`, projects, plan errors; golden plans match. Contracts: the 15 scheduling, dependency and project contracts |
| J4 | Resilience and data | Step and scenario retry, repeat, time budgets, quarantine, flaky, fail-fast; CSV, JSON, YAML, Excel loaders. **All 42 contracts pass** |
| J5 | JUnit Platform and reports | `TestEngine`, IDE runs of one scenario, Maven and Gradle example projects, console, NDJSON, JUnit XML and Cucumber JSON; golden events match; `bddr report` and VS Code read Java runs |
| J6 | Plugins and HTML | Playwright, Selenium (with Grid) and HTTP plugins; the HTML report shell shared by both engines |
| J7 | First release | CLI subset (`plan`, `validate`, `list`, `steps --json`, `--shard`, `--rerun-failed`); Java pages on the docs site; a showcase project; `0.1.0` on Maven Central |

## 9. Decisions needed from the owner

1. **Architecture:** native JVM engine (recommended) or a JVM step host driven by Node.
2. **Java baseline:** Java 17 (what JUnit 6 requires; widest reach) or Java 21 (virtual threads for worker slots).
   Recommendation: build for 17, use virtual threads when the runtime has them.
3. **Build tool for `java/`:** Gradle (recommended for a multi-module library) or Maven. Users can use either.
4. **Maven coordinates:** `io.github.afsarali273:bddr-*`, or a domain you own.
5. **Dependency injection:** built-in constructor injection first, with Spring and Guice adapters later (recommended),
   or Spring from day one.
6. **Schema freeze method** (blocks J0): generate the JSON Schemas from the TypeScript types with a dev dependency
   (recommended), or write them by hand.

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| The engines drift apart | Conformance, golden plans and golden events in CI; contract changes go into `conformance/` first |
| Threads cannot be killed like promises | Time budgets interrupt the thread and fail the scenario; steps that ignore interrupts are reported, as the TypeScript inline pool already does |
| JUnit's own execution model fights bddr's scheduling | The engine schedules and only reports to JUnit |
| Maven Central publishing setup | Do it in J1 with a snapshot release, not at the end |
| Feature parity questions from users | A parity table on the docs site, updated each milestone |
