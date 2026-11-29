# Testing bddr itself

Four layers, from fastest to most realistic. CI runs all of them (`.github/workflows/ci.yml`).

| Layer | Command | What it proves |
| --- | --- | --- |
| Unit and CLI tests | `npm test` | Each package, plus the built CLI against fixture projects (about 500 tests) |
| Conformance | `npx vitest run conformance` (also part of `npm test`) | Language-neutral contract in `conformance/`: every port (TypeScript now, Java and Python later) must pass the same features and expected results |
| Verify | `npm run verify` | Typecheck, all tests, and the example projects (basic, orchestration, process pool, resilience) |
| Feature check | `node feature-check/run.mjs` | Every feature through the real CLI: exit codes, statuses, report files, event timestamps (concurrency, overlap, order). See `feature-check/README.md` |

Browser and network checks (area J of the feature check) run only on a machine with Chrome and internet:
`node feature-check/run.mjs --only J`. CI runs the offline 112 with `--skip-browsers --skip-network`.

## Conformance suite

`conformance/features/<name>.feature` plus `<name>.expected.json`. The shared step vocabulary, the hooks and the
expected-file keys (statuses, trace, ordering and concurrency constraints) are documented in `conformance/README.md`.
A new engine passes the suite unchanged. CLI-level behaviour (`--shard`, `--rerun-failed`, exit codes) is tested in each
port's own CLI tests and in the feature check.

## Adding a test
- Behaviour of one function: a unit test beside the package (`packages/*/test`).
- Behaviour every port must share: a conformance feature. Keep sleeps at 100 ms or more.
- Behaviour only visible through the CLI or timing: a check in `feature-check/checks/`.
