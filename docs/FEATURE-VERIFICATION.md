# Feature verification report

_Audit date: 2026-11-28, extended 2026-11-29_

This report records live verification of the framework features and the examples under `examples/`. It is intentionally
separate from the design documents: a feature is marked **PASS** only when a command was executed and its result was
observed. **BLOCKED** means the test could not exercise the framework because of the local browser/runtime environment.

## Environment

- macOS, Node.js `v23.8.0`, npm `10.9.2`
- Google Chrome `158.0.8127.88`
- Installed ChromeDriver `140.0.7339.80` (incompatible with Chrome 158)
- Playwright `1.65.1`; Chromium and Firefox launch successfully
- Selenium WebDriver `4.54.0` in the showcase and project examples
- Network access was available for the public demo sites and APIs

## Command results

| Area | Command/result | Status |
| --- | --- | --- |
| Core framework | `npm install && npm run verify` — 36 test files, **487 tests passed**; basic, orchestration (inline/process), and resilience examples passed | **PASS** |
| Fixture examples | `examples/fixtures` passed **4/4** inline and **4/4** with `--pool process`. Two named projects passed **8/8**. Event attachments confirmed the failed cart snapshot and both serial draft snapshots. | **PASS** |
| Playwright plugin | `plugins/playwright: npm run verify` — **18/18** plugin tests | **PASS** |
| Selenium plugin | `plugins/selenium: npm run verify` — **13/13** plugin tests | **PASS** |
| Axios offline example | `examples/axios-offline: npm install && npm run verify` — **6/6 scenarios, 15/15 steps** | **PASS** |
| Playwright offline example | `examples/playwright-offline: npm install && npm run verify` — **6/6 scenarios, 17/17 steps** | **PASS** |
| Selenium offline example | `examples/selenium-offline: npm install && npm run verify` — validation passed; live run blocked by ChromeDriver/Chrome mismatch | **BLOCKED (environment)** |
| Playwright projects | `examples/playwright-projects: npm run verify` — **18/18 scenarios, 52/52 steps**; setup, API, Chromium, Firefox and Pixel 7 mobile projects all passed | **PASS** |
| Playwright project selection | `npm run test:firefox` — **6/6**; `npm run test:matrix` — **16/16**; process pool + project — **6/6**; `--project mobile --no-deps` — **5/5** | **PASS** |
| Selenium projects | After rebuilding the local plugin package: validation passed and Firefox selection passed **7/7**. The direct Chrome launch hit the driver mismatch. Chrome and Chrome-narrow passed **13/13** through Grid, including setup. | **PASS via Grid** |
| Playwright live showcase | `examples/playwright-showcase: npm install && npm run verify` — **139/139 scenarios, 569/569 steps**, one intentional flaky scenario recovered on retry | **PASS** |
| Selenium live showcase | `examples/selenium-showcase: npm install && npm run verify` — validation passed; all **33 UI scenarios** blocked by ChromeDriver mismatch. Firefox smoke (`--tags @smoke -D browser=firefox`) passed **5/5 scenarios, 16/16 steps** | **BLOCKED (environment)** |

## Project feature matrix

| Implemented feature | Evidence | Status |
| --- | --- | --- |
| Scenario copies are namespaced by project | Playwright plan shows 18 copies; console/report output includes `[chromium]`, `[firefox]`, `[mobile]` | **PASS** |
| Project tags and feature selection | Setup/API/UI projects select the intended scenarios; the project plan reports 1 + 2 + 5 + 5 + 5 | **PASS** |
| Project dependencies | UI projects wait for `setup`; setup health ran before dependent UI scenarios | **PASS** |
| Per-project params | `maxWidth` and locale assertions pass for desktop and mobile projects | **PASS** |
| Plugin `use` overrides | Playwright browser/device/context settings and Selenium browser settings pass after local plugin builds | **PASS (source/build)** |
| Playwright device emulation | Pixel 7 mobile project passed its 500px layout assertion and login journey | **PASS** |
| API-only projects | API project ran without opening a browser; health and product scenarios passed | **PASS** |
| Matrix projects | `--matrix browser=chromium,firefox` produced and passed 16 scenarios | **PASS** |
| `--project` filtering and dependency inclusion | Firefox selection included setup; `--no-deps` ran the selected mobile scenarios alone | **PASS** |
| Profiles with projects | The `smoke` profile selected one login per browser and pulled in shared setup once (3 scenarios, 10 steps). The `ci` profile with Firefox passed 6 scenarios and wrote a JUnit report. | **PASS** |
| Serial and parallel project scheduling | The Playwright smoke run passed in both modes. Event timestamps show separate projects by default and browser overlap with `projectMode=parallel`. The full serial example passed 18 scenarios with overlap inside projects only. | **PASS** |
| Groups with projects | The orchestration example passed 18 scenarios in each mode. Checkout members overlapped within each project, payments stayed exclusive to their shared lock, and each report waited for its own groups. | **PASS** |
| Inline and process pools | Playwright process-pool project run passed; root orchestration inline/process runs passed | **PASS** |
| Project-scoped serial groups and reused sessions | Checkout/journey serial scenarios passed independently in each project | **PASS** |
| Project-aware reports | HTML/JUnit reports were generated by the project examples; console output shows project badges | **PASS (generation)** |
| Project `-D` parameter precedence/warnings | Covered by CLI/plugin unit tests; not duplicated in a live public-site run | **PASS (automated), not live** |
| Project globs, `--set`, rerun/shard/report merge | Covered by implementation tests; no separate live showcase scenario yet | **PASS (automated), not live** |

## Findings and gaps

### 1. Published plugin artifacts do not yet contain the project-aware implementation

The project examples use local `file:` package links. Before rebuilding `plugins/playwright` and
`plugins/selenium`, their installed `dist` files did not contain the new `projectOptions()` integration; Selenium project
selection therefore silently used the default Chrome configuration. Rebuilding each plugin and refreshing the example
install made the project runs behave correctly.

(Resolved by the 0.2.0 release, 2026-11-29.) The `0.1.1` packages the showcase examples used exposed the older plugin `dist` shape. This
should be resolved by rebuilding and publishing the project-support release before treating projects as a consumer-ready
feature.

### 2. Selenium Chrome runs are environment-blocked

The local executable is `ChromeDriver 140.0.7339.80`, while Chrome is `158.0.8127.88`. All affected Selenium Chrome
scenarios fail at session creation in the direct-launch configuration. Firefox passes. A Grid with a matching ChromeDriver
passed both Chrome projects, as shown below. The direct-launch Chrome showcase still needs a compatible driver or Grid.

### 3. Remaining design-level items

The project design still explicitly leaves per-project worker counts/retries/timeouts, teardown projects, and project
separation in Cucumber Messages/living docs for a later change. The broader roadmap also still lists the VS Code
extension, plugin extension points, HTTP steps, Allure, MCP integration, and Java/Python ports.

## Recommended next verification pass

1. Rebuild and publish all seven packages with the project-aware plugin artifacts, then repeat the project examples from a
   clean npm install.
2. Run the full Selenium showcase with a matching ChromeDriver or a Selenium Grid.
3. Add a CI job that runs `examples/playwright-projects` and the Firefox Selenium smoke path, with Chrome/Selenium Grid
   coverage in an environment that owns the browser versions.

## Remote browser verification

These checks use the rebuilt local plugins. See [REMOTE-BROWSERS.md](REMOTE-BROWSERS.md) for the configuration.

| Check | Observed result |
| --- | --- |
| Selenium capability passthrough | The real JavaScript client sent `browserName`, browser version, platform, `webSocketUrl` and nested vendor options to a loopback WebDriver endpoint without bddr browser arguments. Navigation and the session `DELETE` were observed. |
| Selenium Grid 4.39.0 | A local standalone Grid started real Firefox and Chrome sessions using project-level passthrough settings. Both page-title checks passed and Grid released both sessions. Chrome used a matching ChromeDriver 158 provisioned for the test. |
| Selenium projects through Grid | In `examples/selenium-projects`, `npx bddr run --project chrome --project chrome-narrow -D server=http://127.0.0.1:<port>` passed **13/13 scenarios, 33/33 steps**, including setup, shared journeys, additional sessions and the narrow layout assertion. |
| Playwright WebSocket and CDP | Two projects connected to a Playwright browser server and a separate Chromium instance exposing CDP. Both rendered the test page. Plugin tests also assert forwarding of connection headers, timeout and the unmodified provider URL. |
| Playwright through Selenium Grid | A Chromium launch project using `channel: 'chrome'` and `SELENIUM_REMOTE_URL` rendered the test page on Chrome 158. Grid released the session after a short delay. |
| Cloud provider docs examples | Parsed the BrowserStack and LambdaTest configs with dummy credentials and verified the generated provider URLs and capability JSON. The shared SauceDemo scenario passed for both configs through a local Playwright WebSocket server. |
| Public cloud accounts | Unverified. Provider credentials and a subscribed endpoint are needed to check their device inventory, artifacts and dashboard behavior. |

Regression checks passed with `npm run verify` at the repository root (487 tests), `npm --prefix plugins/playwright run verify`
(18 tests) and `npm --prefix plugins/selenium run verify` (14 tests).


## Sandbox live-testing round (cloud sandbox with real Chrome/Playwright, 2026-11-29)

A separate cloud sandbox (real Chrome 153 + chromedriver, downloaded Playwright Chromium/Firefox, live network) was used
to run every documented feature area one by one against real, non-mocked scenarios: Gherkin/Markdown spec language,
hooks/fixtures/context, all 5 data formats, orchestration (parallel/serial/locks/@exclusive/dependsOn/@priority, verified
by measuring actual concurrency from event timestamps, not just status), dependencies, resilience (retry/flaky/
quarantine/time-budgets/Ctrl+C), reporting, CLI (profiles/validate/sharding/debugger/watch), projects, and the live
plugin/showcase examples. 73 checks, 120 real CLI runs, 647 scenarios, 1,570 steps, all passed.

That pass found 4 real issues, now fixed in this repo:

| Finding | Root cause | Fix |
| --- | --- | --- |
| `{{i}}`/`{{n}}` outside quotes reported as an undefined step (e.g. `a {int} ms task number {{i}}` against a step defined as `a {int} ms task number {int}` with `@repeat`) | Only the raw, unsubstituted template text was checked against step definitions | `executor.ts`/`validate.ts` now fall back to matching the first-repetition substitution (`hasIterationPlaceholder`, `substituteIteration`) when the literal template doesn't match |
| Console reporter printed `PASSED` on a run with spec parse errors (exit code was already 2) | The final line used only `e.success`, which parse errors don't affect | Prints `ERROR: n spec problem(s), see "Parse errors" above` instead, whenever `parseErrors.length > 0` |
| Selenium showcase: "Key presses are reported" intermittently failed (stale element / page reload) | Sending the key straight to the page's single `<input>` submits its enclosing `<form>` on Enter, reloading the page | Focus the `<h3>` heading and send the key via the Actions API instead of the input directly |
| Selenium showcase: "Fill the cart" intermittently failed to register the add-to-cart click (reproduced 4/4 times with Chrome's default prefs, 0/4 with them disabled) | Chrome's "password found in a data breach" dialog appears after the SauceDemo login and can intercept the next click | Fixed at the plugin level: `@bddr/selenium` now defaults `prefs` disabling the password manager/leak-detection dialog for Chrome and Edge (your own `capabilities.*.prefs` still win); the showcase's own config (pinned to published `0.1.1`) sets the same prefs directly. `addProduct()`/`sortBy()`/`names()` were also made stale-safe as a second layer of robustness. |

Regression after the fixes: `npm run verify` 501/501 tests (37 files), Playwright plugin 18/18, Selenium plugin 15/15
(includes a new test asserting the prefs default and that user-supplied prefs win), axios 10/10.

The two findings first left open as owner decisions have since been resolved (2026-11-29):

- **`bddr validate` and run filters**: validate still checks every scenario in the configured specs, so work in progress
  cannot rot, but a scenario that the run's own filters exclude (config/profile `tags`, `--tags`, `--name`, paths) now
  reports undefined and ambiguous steps as **warnings** (marked "excluded from the run by its filters") instead of
  errors. `examples/basic`'s `@wip` scenario no longer fails `bddr validate`.
- **Empty shards**: a shard with nothing to run still exits 0, and now writes a valid, empty events file (`runStarted`
  and a successful `runFinished`) for each `ndjson` reporter, so `bddr report shard-*.ndjson` needs no special case.

## Complete end-to-end validation round (2026-11-29)

The sandbox harness now lives in the repo as `feature-check/` (see its README). It runs the real built CLI against real
projects and judges what happened from exit codes, statuses and **event timestamps** (peak concurrency, overlap,
ordering), not only pass/fail. 119 checks: the original 73 plus **46 new cross-feature checks** (L1-L20, M1-M15, N1-N11)
that combine projects, profiles, dependencies, groups, `@serial` features, locks, `@exclusive`, `@priority`, retries,
flaky and quarantine, shards, `--rerun-failed`, both pools, time budgets, signals, hooks, data rows, outlines,
selection and malformed input. Two fixture projects (`feature-check/projects/cross`, `cross2`) hold the scenarios;
`bddr validate`, `plan`, `list`, `steps`, `docs` and `report` are exercised on them too.

Result of the final run: **112 passed, 0 failed, 7 skipped** (the 7 skipped are the browser and public-site checks J1-J7,
which need real browsers and network and are run in the cloud sandbox). Root `npm run verify` is 507/507.

Behaviour confirmed (selected): with serial projects, project `a` finishes before `b` starts and the seed project before
both; with parallel projects the two overlap but a `@serial` feature, a serial group, `@lock` holders and `@exclusive`
still never overlap (locks are global across projects, serial chains and groups are per project); `-w`, `--set workers`
and profiles give the documented peak concurrency; a failing scenario in each project skips only its own hard dependents;
`--shard` keeps serial chains, groups and dependency chains together and the merged report is complete; `--rerun-failed`
after merged shards reruns exactly the failed, skipped and quarantined-failed copies and not flaky passes; `onDependencyFailure`,
outline-family dependencies, group retry and group time budgets are per project; hooks run once per run (BeforeAll/AfterAll)
and once per feature copy; 600 scenario copies run in about a second in either pool.

Real bugs found and fixed in this round (each with a regression test):

| Finding | Root cause | Fix |
| --- | --- | --- |
| Ctrl+C with the process pool crashed the parent with an unhandled `ERR_IPC_CHANNEL_CLOSED` (exit 1, no reports) when a worker was running a step | On interrupt the parent kills the workers, then still sends them a close request; the child was not yet marked dead, so `child.send` failed with an unhandled `error` event | `Lane.request` checks `connected`, uses the send callback and the lane has an `error` listener; the request fails with a worker-crashed error instead |
| SIGTERM (`docker stop`, CI cancel) killed bddr instantly: no events, no reports, no After hooks, workers left behind | Only SIGINT was handled | SIGTERM is handled like SIGINT (same cleanup and reports) and exits **143** |
| `--timeout abc` silently became `NaN` and the run went on | `Number(value)` without validation | `--timeout` must be a whole number of milliseconds, otherwise exit 2 |
| `--set retry=abc` (and typos like `retry.scnario=2`) silently did nothing | A string spread into the retry object and unknown keys were ignored | Unknown `retry.*` options and non-object `retry` are usage errors (exit 2) naming the valid options |
| `-f nosuchreporter` crashed with a stack trace | The reporter factory error was not a `UsageError` | Reported as a one-line usage error, exit 2 |
| The same explicit `@id` twice in one file was silently renamed to `id@<line>`, so `@dependsOn:id` bound to the first one only (the same duplicate across two files was already an error) | `assignStableIds` disambiguated every collision | A repeated explicit `@id` in a file is a parse error naming both lines; repeated scenario *names* are still told apart by line |
| `ctx.from("seed")` in another project said only "no scenario with this id in the plan" | Ids of other projects need the project suffix, and the message did not say so | The message lists the copies that exist: `Copies in other projects need the project suffix: "seed@seed"` |

Notes recorded from the round (no change needed): the `@quarantine` JUnit message carries the failure text, not a reason
(the tag takes no value); on Ctrl+C every scenario that has not run is reported as skipped with a start and finish event;
default `@priority` is 0, so `@priority:1` runs after unprioritised ready scenarios.

## Final validation round (2026-11-29, after the 0.2.0 release)

Run on Linux against the published `@bddr/*` 0.2.0 packages.

| Area | Result |
| --- | --- |
| `npm run verify` | 518 tests passed, plus all offline example projects (now including `examples/ci`) |
| Plugin suites, feature-check offline | passed; 112 passed, 0 failed, 7 skipped |
| Browser and network checks (J1-J7) | axios, Playwright (Chromium, Firefox, Pixel 7 projects) and both showcases passed. Selenium needed `--no-sandbox` for Chrome (running as root in a container); Firefox passed without it |
| Finding | Sequential shard runs wrote history between shards, so the split changed from shard to shard (duplicate and skipped scenarios). **Fixed**: sharded runs no longer write history; `bddr report --save-history` records the merged run. Test added |

