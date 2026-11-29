import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FX, intervals, tmp } from '../lib.mjs';

const DEPS = FX('deps-project');
const area = 'Dependencies and the execution plan';
const EXPECTED = {
  'seed-users': 'passed', 'seed-catalogue': 'passed', 'place-order': 'passed', 'cancel-order': 'passed', 'take-payment': 'passed',
  refund: 'passed', broken: 'failed', 'uses-broken': 'skipped', 'soft-uses-broken': 'passed', report: 'passed', 'report-after-broken': 'skipped',
};

/** A throw-away project with one feature file (for plan-error checks). */
function mini(feature) {
  const dir = tmp('bddr-plan-');
  mkdirSync(join(dir, 'features'));
  mkdirSync(join(dir, 'steps'));
  writeFileSync(join(dir, 'features/x.feature'), feature);
  writeFileSync(join(dir, 'steps/s.mjs'), "import { Given } from '@bddr/runtime';\nGiven('ok', () => {});\n");
  return dir;
}

export default [
  {
    id: 'E1', area, feature: 'Hard, soft and group dependencies; a failure skips hard dependents only',
    run(c) {
      for (const pool of ['inline', 'process']) {
        const r = c.run(DEPS, ['run', '--pool', pool, '-w', '3']);
        c.eq(r.code, 1, `${pool}: exit code (one scenario fails on purpose)`);
        c.eq(r.status, EXPECTED, `${pool}: statuses`);
        const iv = Object.fromEntries(intervals(r.events).map((i) => [i.id, i]));
        c.ok(iv['place-order'].start >= iv['seed-users'].end, `${pool}: place-order waited for its dependency`);
        const reason = r.events.find((e) => e.type === 'scenarioFinished' && e.scenarioId === 'uses-broken').reason;
        if (pool === 'inline') c.see(`hard dependent of the failing scenario skipped: "${reason}"; the soft dependent ran and passed`);
      }
      c.see('11 scenarios: identical statuses in the inline pool and in worker processes; dependents started only after their dependencies finished');
    },
  },
  {
    id: 'E2', area, feature: '@requires:<file>: a feature waits for another feature file (hard and :soft)',
    run(c) {
      const r = c.run(FX('requires-project'), ['run', '-w', '3']);
      c.eq(r.code, 1, 'exit code (the setup feature fails on purpose)');
      c.eq(r.status, {
        'features/a-setup.feature::seed-the-database': 'failed',
        'features/b-orders.feature::place-an-order': 'skipped',
        'features/c-extras.feature::runs-whatever-setup-did': 'passed',
      }, 'statuses');
      const iv = Object.fromEntries(intervals(r.events).map((i) => [i.id.split('::')[0], i]));
      c.ok(iv['features/c-extras.feature'].start >= iv['features/a-setup.feature'].end, 'soft dependent waited');
      const reason = r.events.find((e) => e.type === 'scenarioFinished' && e.scenarioId.includes('b-orders')).reason;
      c.see(`setup feature failed → @requires:a-setup.feature skipped ("${reason}"); @requires:a-setup.feature:soft waited, then ran and passed`);
    },
  },
  {
    id: 'E3', area, feature: 'Selecting a scenario pulls in its dependencies; --no-deps does not',
    run(c) {
      const withDeps = c.run(DEPS, ['run', '--tags', '@id:refund']);
      const ids = Object.keys(withDeps.status);
      c.ok(ids.includes('refund') && ids.length > 1, 'dependencies pulled in');
      const plan = withDeps.events.find((e) => e.type === 'planReady');
      c.ok(plan.scenarios.some((s) => s.pulledInBy?.length), 'pulledInBy recorded');
      const none = c.run(DEPS, ['run', '--tags', '@id:refund', '--no-deps']);
      c.eq(Object.keys(none.status), ['refund'], '--no-deps');
      c.see(`--tags @id:refund ran ${ids.length} scenarios (${ids.filter((i) => i !== 'refund').join(', ')} pulled in); with --no-deps only refund`);
    },
  },
  {
    id: 'E4', area, feature: 'Plan errors stop the run before anything executes: cycles, unknown ids, duplicate ids (exit 2)',
    run(c) {
      const cycle = c.run(mini('Feature: C\n  @id:a @dependsOn:b\n  Scenario: a\n    Given ok\n  @id:b @dependsOn:a\n  Scenario: b\n    Given ok\n'), ['run']);
      c.eq(cycle.code, 2, 'cycle exit code');
      c.has(cycle.out + cycle.err, 'Dependency cycle', 'cycle message');
      const unknown = c.run(mini('Feature: U\n  @dependsOn:ghost\n  Scenario: u\n    Given ok\n'), ['run']);
      c.eq(unknown.code, 2, 'unknown exit code');
      c.has(unknown.out + unknown.err, '@dependsOn:ghost: no scenario has this id', 'unknown message');
      const dup = c.run(FX('dup-id-project'), ['run']);
      c.eq(dup.code, 2, 'duplicate exit code');
      c.has(dup.out + dup.err, 'is duplicated at', 'duplicate message');
      c.eq([cycle, unknown, dup].map((r) => Object.keys(r.status).length), [0, 0, 0], 'nothing ran');
      c.see('cycle a → b → a, @dependsOn:ghost and a duplicated @id across two files: each exit 2 with a precise message, 0 scenarios executed');
    },
  },
  {
    id: 'E5', area, feature: '`bddr plan`: text, JSON, Mermaid and --explain',
    run(c) {
      const text = c.run(DEPS, ['plan'], { events: false });
      c.has(text.out, 'Plan: 11 scenario(s)', 'text');
      const json = JSON.parse(c.run(DEPS, ['plan', '--plan-format', 'json'], { events: false }).out);
      c.eq(json.nodes.length, 11, 'json nodes');
      const mermaid = c.run(DEPS, ['plan', '--plan-format', 'mermaid'], { events: false }).out;
      c.ok(mermaid.startsWith('flowchart LR') && mermaid.includes('-->'), 'mermaid');
      const explain = c.run(DEPS, ['plan', '--explain', 'uses-broken'], { events: false }).out;
      c.has(explain, 'waits for:', 'explain');
      c.has(explain, 'broken [hard', 'explain hard dependency');
      c.see('text plan (11 scenarios, groups, waits), JSON (11 nodes), a Mermaid flowchart with edges, and --explain uses-broken ("waits for: broken [hard: ...]")');
    },
  },
];
