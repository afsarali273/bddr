import { defineConfig } from '@bddr/cli';

/**
 * A CI-ready setup. Independent feature files, one dependency chain and one lock, so the shards can split the work. It adds what a pipeline needs:
 *   - machine-readable results: NDJSON events (merge shards), JUnit (CI test tab), HTML (artifact),
 *   - run history, so --shard balances by real durations,
 *   - a retry policy that tells flaky from broken: retried passes are reported as flaky, and `failOnFlaky` can be turned on.
 * Run it locally with `npm run example:ci` (three shards, then a merged report), or copy github-actions/e2e.yml.
 */
export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  workers: 4,
  retry: { scenario: 1 },
  history: { dir: 'reports/history', keep: 20 }, // read by shards, written by `bddr report --save-history`,
  reporters: [
    'progress',
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['html', { outputFile: 'reports/report.html', title: 'CI example' }],
    ['ndjson', { outputFile: 'reports/events.ndjson' }],
  ],
});
