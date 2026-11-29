# feature-check

Runs every bddr feature through the **real built CLI** against real projects and judges what happened: exit codes,
statuses, report files and event timestamps (peak concurrency, overlap, ordering). No mocks. Writes a Markdown report.

```bash
npm run build                                   # the checks run packages/cli/dist
node feature-check/run.mjs                      # everything; report in docs/FEATURE-TEST-REPORT.md
node feature-check/run.mjs --skip-browsers --skip-network     # offline: no browsers, no public sites (112 checks)
node feature-check/run.mjs --only L,M,N         # areas (letter) or single checks (L3, N9)
node feature-check/run.mjs --report out.md
```

| Area | Checks |
| --- | --- |
| A-C | spec language, hooks/context, data formats |
| D-F | orchestration, dependencies, resilience |
| G-I | reporting, CLI, projects |
| J | plugin examples and public-site showcases (need browsers and network: `--skip-browsers` skips them) |
| K | `npm run verify` and the plugin suites |
| L, M, N | cross-feature edge cases (`checks/cross.mjs`, `cross2.mjs`, `edge.mjs`) |

Fixture projects are in `projects/`: `cross` (projects + groups + serial + locks + retries in one config) and `cross2`
(data rows, outlines, group retry and budgets, crashes, `@requires`, hooks, `@serial` semantics). Throw-away projects are
built with `miniProject()` in `lib.mjs`. Scratch output goes to `feature-check/.work/` (git-ignored).

Add a check: export `{ id, area, feature, run(c) }` from a module in `checks/` and list the module in `run.mjs`. Use
`c.run(dir, args)` for a CLI run (returns `code`, `out`, `err`, `events`, `status`, `summary`), `c.eq/ok/has` to assert and
`c.see(line)` to record evidence for the report. Assert on timestamps (`intervals`, `peak`, `anyOverlap`), not sleeps.
