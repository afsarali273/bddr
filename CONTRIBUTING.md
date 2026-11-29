# Contributing to bddr

Thanks for helping. Bug reports, ideas, docs fixes and pull requests are all welcome.

## Set up

```bash
git clone https://github.com/afsarali273/bddr.git && cd bddr
npm install
npm run build          # compile all packages
npm run verify         # typecheck, all tests, and the example projects
```

Node.js 20.10 or newer is required.

## Where things live

| Path | What |
| --- | --- |
| `packages/core` | Gherkin compiler, data loaders, tags, selection, planner, run history, event schema |
| `packages/runtime` | Step registry, hooks, context, executor, scheduler, process pool, logging |
| `packages/reporters` | Console, HTML, NDJSON, JUnit, Cucumber JSON and Messages, living docs |
| `packages/cli` | The `bddr` command, config loading, file discovery |
| `plugins/*` | Playwright, Selenium and axios integrations |
| `conformance` | Language-neutral contracts every port must pass |
| `feature-check` | End-to-end validation through the real CLI |
| `extensions/vscode` | The VS Code extension |
| `website` | Documentation site (edit `website/src/*.page`, then `node website/tools/build-pages.mjs`) |
| `docs` | Implementation notes, decisions, roadmap, status |

## Making a change

1. Open an issue first for anything larger than a small fix, so we can agree on the approach.
2. Add a test where the change belongs: a unit test beside the package, a conformance contract for behaviour every
   port must share, or a feature-check for behaviour visible only through the CLI. See [docs/TESTING.md](docs/TESTING.md).
3. Run `npm run verify` and, for CLI or scheduling changes, `node feature-check/run.mjs --skip-browsers --skip-network`.
4. Update the docs page and `CHANGELOG.md` (Unreleased) when behaviour changes.
5. Keep pull requests focused, with a clear description of what changed and why.

## Releases

Maintainers release with the steps in [docs/RELEASING.md](docs/RELEASING.md).
