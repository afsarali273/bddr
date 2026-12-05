# Changelog

All notable changes to the `@bddr/*` packages. The packages are versioned together.

## 0.2.2 (2026-12-06)

### Fixed
- Rule hooks now see the tags a rule inherits from its feature (as scenario hooks always did): `BeforeRule('@ui', ...)` runs for a
  rule inside a `@ui` feature.

### Added
- Conformance suite: 42 contracts (was 18): ambiguous and non-strict steps, soft assertions, parameter types, data-table views,
  translated keywords, stable ids, duplicate ids, JSON data, rule backgrounds and hooks, hook failures, scenario-level step defaults,
  concurrent repetitions, run-level retry policy, failOnFlaky, fail-fast, exports between scenarios, group dependencies,
  `@requires` across files, selection with and without dependencies, plan errors, group options, featureMode and `@parallel`,
  parallel projects with params. The harness supports multi-file contracts.

## 0.2.1 (2026-11-29)

### Fixed
- Sharded runs (`--shard`) no longer write run history. Each shard saved its durations before the next planned, so sequential or
  racing shards could plan different splits: some scenarios ran twice and others never ran. `bddr report ... --save-history`
  records the merged run instead.

### Added
- `bddr report --save-history`; `examples/ci` (sharded run with a merged report and a GitHub Actions workflow); docs pages
  Running in CI, Troubleshooting, Release notes and Testing bddr itself.

## 0.2.0 (2026-11-29)

### Added
- **Projects**: run the same specs under several configurations in one run (`projects`, `--project`, `--matrix`, `ctx.params`,
  per-project ids such as `login@staging`, `projectMode`, project `dependsOn`).
- **Serial features** (`@serial` on a Feature or Rule), one browser session per serial feature.
- **`@requires:<file.feature>`** spec-level preconditions, and duplicate-`@id` checks across files.
- **Remote browsers** for the Playwright and Selenium plugins (Selenium Grid, `SELENIUM_REMOTE_URL`).
- **Step catalogue** (`bddr steps --json`) and the VS Code extension preview (run buttons, step links, Gherkin colours).
- **Ctrl+C and SIGTERM handling**: pending scenarios are reported as skipped, the events file ends with `runFinished`,
  exit codes 130 (SIGINT) and 143 (SIGTERM); the process pool stops its workers.
- Conformance suite grew from 10 to 18 features: groups, group dependencies, `@serial`, locks, `@exclusive`, `@priority`,
  quarantine and flaky, group retry, time budgets.
- `feature-check/`: an end-to-end validation harness that drives the real CLI (112 offline checks run in CI).

### Fixed
- Invalid option values (`--timeout abc`, `--set retry=abc`, unknown `retry.*` keys, unknown reporter) now exit with a usage
  error (exit 2) and no stack trace.
- Repeating an explicit `@id` inside one file is a parse error.
- `ctx.from('x')` errors now say when the scenario exists in another project (`seed@seed`).
- `--shard` warning about `@exclusive` now fires when projects are used.
- Selenium plugin disables Chrome's password-leak dialog by default (your own `prefs` still win).
- Iteration-placeholder step matching, a misleading PASSED status, and `validate` warnings for scenarios a run excludes.

### Changed
- Exit codes are `0` pass, `1` test failure, `2` usage or configuration error, `130` SIGINT, `143` SIGTERM.

## 0.1.1
- `exceljs` is an optional peer dependency (clean `npm audit` for users).

## 0.1.0
- First release: parser, runtime, reporters (console, JUnit, NDJSON, HTML), CLI, Playwright, Selenium and axios plugins.
