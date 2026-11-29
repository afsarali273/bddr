# CI example

Features with independent parts, one dependency chain and one lock, run the way a pipeline runs them: split into shards, results merged into one report. The chain and the lock stay together on one shard; the rest is spread by duration.

```bash
npm run build                 # once, from the repository root
npm run example:ci            # three shards one after another, then a merged HTML and JUnit report
node examples/ci/scripts/run-shards.mjs 4     # four shards
```

Look at `examples/ci/reports/`: `events-1..3.ndjson` (one per shard), `report.html` and `junit.xml` (merged).
`github-actions/e2e.yml` is the same flow on GitHub Actions, with the shards as a job matrix. See the docs pages
"Sharding in CI" and "Running in CI".
