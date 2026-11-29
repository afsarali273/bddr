# Conformance suite

Language-neutral contract that every bddr engine (TypeScript now, Java later) must pass.

```
conformance/
  features/<name>.feature         the spec under test
  features/<name>.expected.json   the expected outcome
  features/<name>/                a contract across several files: *.feature + expected.json (spec URIs relative to the folder)
  data/                           files referenced by @data: tags (the data folder)
  ts/steps.ts                     TypeScript implementation of the shared step vocabulary
  ts/conformance.test.ts          runs every feature and compares with expected.json
```

## Shared step vocabulary

Every engine implements exactly these steps (see `ts/steps.ts` for the reference):

| Step | Behaviour |
| --- | --- |
| `a passing step` | does nothing |
| `a failing step` | throws `Error("boom")` |
| `a pending step` | marks pending |
| `a skipping step` | skips the scenario with reason `"skipped on purpose"` |
| `I record {string}` | appends the text to the run trace |
| `I record the row value {string}` | appends `"<name>=<value>"` from the outline row |
| `I record the param {string}` | appends `"<name>=<ctx.params value>"`, plus ` [<project>]` when the scenario runs in a project |
| `the table has {int} rows` | asserts data-table body row count |
| `the doc string says {string}` | asserts doc string content |
| `a step that passes on execution {int}` | records `execution <k>` (k counts runs of the scenario in this run, group re-runs included); throws until k >= n |
| `a step that sleeps {int} ms` | waits |
| `an ambiguous step` | defined twice (a string and a regular expression), so it is ambiguous |
| `a step that fails with {string}` | throws `Error(<text>)` |
| `I export {string} as {string}` | `ctx.export(<key>, <value>)` (value first, then key) |
| `I record {string} exported by {string}` | records `<key>=<value>` read with `ctx.from(<scenario id>)`, or `<key>=<none>` |
| `I record the scenario id` | records the running scenario's id |
| `a soft check fails with {string}` | records a soft failure with that message; the step fails when it ends |
| `a step that records its start and end after {int} ms` | records `start <k>`, waits, records `end <k>` (k = repetition) |
| `I record the int {int}` / `the float {float}` / `the word {word}` | records `int <n> <isInteger>`, `float <n>`, `word <w>` |
| `I record the colour {colour}` | custom parameter type `colour` (`red\|green\|blue`), transformed to upper case: `colour GREEN` |
| `I record the regex capture (\d+)-(\w+)` | a regular-expression step: records `regex <a> <b>` |
| `I record the table hashes` / `the table rows hash` / `the table raw` | records `k=v,k=v;...`, `k=v,...` and `a\|b;c\|d` |
| `a step that passes on attempt {int}` | records `attempt <k>` (k = ctx.step.attempt); throws until k >= n |
| `a step that fails on repetition {int}` | records `repetition <k>`; throws when k = n |
| `a step that passes on scenario attempt {int}` | records `scenario attempt <k>` (k = ctx.scenario.attempt); throws until k >= n |

Step-level tags (`@repeat`, `@retry`, `@delay`, `@backoff`, `@timeout`, `@concurrency`) and `{{i}}`/`{{n}}` placeholders
are part of the contract (see `step-repeat-retry.feature`).

Hooks used by the suite (registered only for scenarios/features tagged as below):

| Tag | Hook |
| --- | --- |
| `@trace-hooks` (feature) | records `beforeFeature`, `afterFeature` |
| `@trace-hooks` (scenario) | records `before <name>`, `after <name>` |
| `@fail-before` (scenario) | Before hook throws `Error("before failed")` |
| `@fail-feature` (feature) | BeforeFeature hook throws `Error("feature setup failed")` |
| `@trace-hooks` (rule, also inherited from the feature) | records `beforeRule`, `afterRule` |
| `@fail-after` (scenario) | After hook throws `Error("after failed")` |
| `@skip-before` (scenario) | Before hook skips the scenario with reason `"skipped by hook"` |

## expected.json

```json
{
  "scenarios": { "<scenario id>": "passed | failed | skipped | pending | undefined | ambiguous" },
  "steps":     { "<scenario id>": ["passed", "failed", "skipped"] },
  "trace":     ["ordered", "strings", "recorded"],
  "config":    { "workers": 1, "groups": { "name": { "mode": "serial" } } },
  "success":   false
}
```

Only the keys present are compared. `config` = plan options (Phase 3); keep `workers: 1` when asserting `trace` order. Scenario ids follow the stable-id rules in docs/IMPLEMENTATION.md.

## Timing constraints and extra keys (v0.2)

Judged from event timestamps, from a scenario's first `scenarioStarted` to its final (non-retrying) `scenarioFinished`. Keep sleeps >= 100 ms so scheduling jitter cannot flip a result.

| Key | Meaning |
| --- | --- |
| `order: [[a, b], ...]` | `a` finishes before `b` starts |
| `neverOverlap: [[a, b, c], ...]` | no two scenarios in the list overlap |
| `mustOverlap: [[a, b], ...]` | the two overlap (parallelism is real) |
| `exclusive: [id]` | nothing else overlaps `id` |
| `maxConcurrency: n` / `maxConcurrencyOf: [{ids, max}]` | peak concurrency over all scenarios / over the listed ones |
| `attempts: {id: n}` | number of times the scenario finished (scenario retry and group re-runs) |
| `summary: {flaky, quarantined, retried}` | counts of final results |
| `errors: {id: text}` | the scenario's or its steps' error text contains `text` |
| `executor` | `stepTimeoutMs`, `scenarioTimeoutMs`, `retry: {scenario, on, failOnFlaky}`, `strict`, `failFast`, `params` |
| `traceUnordered` | the same strings as the trace, in any order (parallel runs) |
| `select` | tag expression; only matching scenarios are selected (dependencies pulled in unless `config.withDeps` is false) |
| `specErrors` / `planErrors` | each text must appear in a parse / plan error; nothing runs |
| `language` | Gherkin language for files without a `# language:` header |

## Coverage (42 contracts)

| Area | Contracts |
| --- | --- |
| Statuses and steps | `statuses`, `ambiguous-strict`, `non-strict`, `soft-assertions`, `parameter-types`, `arguments`, `data-tables`, `language` |
| Ids and parsing | `stable-ids`, `duplicate-id`, `outlines` |
| Data | `data` (CSV, filters, Examples), `data-json` |
| Hooks and scopes | `hooks`, `rule-backgrounds`, `hook-failures`, `feature-hook-failure` |
| Retries and budgets | `step-repeat-retry`, `step-defaults`, `scenario-retry`, `retry-policy`, `fail-on-flaky`, `quarantine-flaky`, `timeouts`, `fail-fast` |
| Dependencies and selection | `dependencies`, `exports`, `group-dependency`, `requires/`, `selection`, `selection-no-deps`, `plan-errors` |
| Scheduling | `groups-parallel-serial`, `groups-depends`, `group-retry`, `group-options`, `serial-feature`, `feature-mode/`, `locks-exclusive`, `priority` |
| Projects | `projects`, `projects-parallel` |

CLI-level behaviour (`--shard`, `--rerun-failed`, report merging, exit codes 0/1/2/130/143) is covered by each port's CLI tests and the
feature-check harness, not by this suite. Plugin behaviour (browsers, HTTP) is outside the contract.
