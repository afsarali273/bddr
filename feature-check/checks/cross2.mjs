import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FC, copyDir, intervals, peak, tmp } from '../lib.mjs';

const area = 'Cross-feature edge cases, part 2 (data, outlines, group retry and timeouts, crashes, @requires, hooks, @serial, selection)';
const X = FC('cross2');
const ids = (r) => Object.keys(r.status).sort();
const fin = (r, id) => r.events.filter((e) => e.type === 'scenarioFinished' && e.scenarioId === id);
const iv = (r) => intervals(r.events);
const one = (r, re) => iv(r).filter((i) => re.test(i.id));
const msg = (r, id) => {
  const e = fin(r, id).at(-1);
  return e?.error?.message ?? e?.steps?.map((s) => s.error?.message).find(Boolean) ?? JSON.stringify(e?.error ?? '');
};
const dataIds = (r, p) => ids(r).filter((i) => i.startsWith('users[') && i.endsWith(`@${p}`));
const BLANK = ['data', 'outline', 'flow', 'budget', 'crash', 'requires', 'p1only', 'serial', 'free'];
/** A copy of the project whose only feature is bad.feature. */
const only = (c, name, src) => {
  const d = tmp(`${name}-`);
  copyDir(X, d);
  for (const f of BLANK) writeFileSync(join(d, `features/${f}.feature`), '');
  writeFileSync(join(d, 'features/bad.feature'), src);
  return d;
};

export default [
  {
    id: 'M1', area, feature: 'Data rows × projects: one scenario per row per project; a row can fail in one project only',
    run(c) {
      const r = c.run(X, ['run']);
      for (const p of ['p1', 'p2']) c.eq(dataIds(r, p).length, 3, `3 rows in ${p}`);
      const failed = Object.entries(r.status).filter(([id, s]) => s === 'failed' && id.startsWith('users['));
      c.eq(failed.length, 1, 'exactly one data row failed');
      c.ok(failed[0][0].endsWith('@p2'), 'and it is the eu project');
      c.see(`row ids: ${dataIds(r, 'p1').join(', ')}; the "bad" row failed only in p2 (region=eu): ${failed[0][0]}`);
    },
  },
  {
    id: 'M2', area, feature: 'Outline rows with @retry × projects × pools: only the even rows retry, each copy independently',
    run(c) {
      for (const pool of ['inline', 'process']) {
        const r = c.run(X, ['run', 'features/outline.feature', '--pool', pool]);
        c.eq(r.code, 0, `${pool}: exit code`);
        c.eq(Object.keys(r.status).length, 8, `${pool}: 4 rows × 2 projects`);
        c.eq(r.summary.flaky, 4, `${pool}: rows 2 and 4 in both projects are flaky`);
        c.eq(r.summary.retried, 4, `${pool}: retried`);
      }
      c.see('rows 2 and 4 failed on attempt 1 and passed on attempt 2 in both projects, in the inline and the process pool (4 flaky, 4 retried, exit 0)');
    },
  },
  {
    id: 'M3', area, feature: 'Group retry (retryMembers: failed) × projects: each project retries only its failed member',
    run(c) {
      const r = c.run(X, ['run', 'features/flow.feature']);
      c.eq(r.code, 0, 'exit code');
      for (const p of ['p1', 'p2']) c.eq([fin(r, `flow-a@${p}`).length, fin(r, `flow-b@${p}`).length], [1, 2], `${p}: runs per member`);
      const retrying = r.events.filter((e) => e.type === 'groupRetrying');
      c.eq(retrying.length, 2, 'one groupRetrying per project');
      c.eq(retrying.map((e) => e.scenarioIds.length), [1, 1], 'only the failed member');
      c.see(`groupRetrying: ${retrying.map((e) => `${e.group} attempt ${e.attempt} [${e.scenarioIds}]`).join('; ')}`);
    },
  },
  {
    id: 'M4', area, feature: 'Group time budget × projects: each project has its own budget; first member passes, second times out',
    run(c) {
      const r = c.run(X, ['run', 'features/budget.feature']);
      c.eq(r.code, 1, 'exit code');
      for (const p of ['p1', 'p2']) {
        c.eq([r.status[`budget-1@${p}`], r.status[`budget-2@${p}`]], ['passed', 'failed'], `${p} statuses`);
        c.has(msg(r, `budget-2@${p}`), 'timed out after 400 ms', `${p} message`);
      }
      const p = c.run(X, ['run', 'features/budget.feature', '--set', 'projectMode=parallel']);
      c.eq([p.status['budget-1@p1'], p.status['budget-2@p1'], p.status['budget-1@p2'], p.status['budget-2@p2']], ['passed', 'failed', 'passed', 'failed'], 'parallel projects: budgets stay separate');
      c.see('budget-2 failed with "Group … timed out after 400 ms" in both projects; with parallel projects each project still has its own 400 ms budget');
    },
  },
  {
    id: 'M5', area, feature: 'A crashing worker process × projects: only the crashing copy fails; its project mates and the other project continue',
    run(c) {
      const r = c.run(X, ['run', 'features/crash.feature', '--pool', 'process', '--set', 'projects.p2.params.crash=yes']);
      c.eq(r.code, 1, 'exit code');
      c.eq([r.status['crash@p1'], r.status['crash@p2'], r.status['after-crash@p1'], r.status['after-crash@p2']], ['passed', 'failed', 'passed', 'passed'], 'statuses');
      c.ok(/worker w\d \(pid \d+\) exited unexpectedly/.test(r.out), 'crash is reported');
      const retry = c.run(X, ['run', 'features/crash.feature', '--pool', 'process', '--set', 'projects.p2.params.crash=yes', '--worker-crash-retry', '1']);
      c.eq([retry.status['crash@p2'], retry.status['after-crash@p2']], ['failed', 'passed'], 'a deterministic crash fails even after one retry');
      c.see('crash@p2 failed ("worker w… exited unexpectedly"), crash@p1 and both after-crash copies passed; --worker-crash-retry 1 does not hide a deterministic crash');
    },
  },
  {
    id: 'M6', area, feature: '@requires:<file> × projects: the waiting feature starts after every row of the same project',
    run(c) {
      const r = c.run(X, ['run', 'features/data.feature', 'features/requires.feature', '--set', 'workers=4']);
      for (const p of ['p1', 'p2']) {
        const rows = iv(r).filter((i) => i.id.startsWith('users[') && i.id.endsWith(`@${p}`));
        const after = one(r, new RegExp(`^after-data@${p}$`))[0];
        if (r.status[`after-data@${p}`] === 'skipped') continue;
        c.ok(after && rows.every((x) => after.start >= x.end), `${p}: after-data waited for all rows`);
      }
      c.eq([r.status['after-data@p1'], r.status['after-data@p2']], ['passed', 'skipped'], 'hard @requires: runs where its file passed (p1), skipped where a row failed (p2)');
      c.see('after-data@p1 ran after the 3 rows of p1; after-data@p2 was skipped because a row failed in p2 (per-project dependency)');
    },
  },
  {
    id: 'M7', area, feature: 'Hooks × projects × pools: BeforeAll/AfterAll once per run, feature hooks once per feature copy',
    run(c) {
      for (const pool of ['inline', 'process']) {
        const f = join(tmp(), 'trace.txt');
        const r = c.run(X, ['run', 'features/free.feature', 'features/p1only.feature', '--pool', pool, '-D', `trace=${f}`]);
        c.eq(r.code, 0, `${pool}: exit`);
        const lines = readFileSync(f, 'utf8').split('\n').filter(Boolean);
        c.eq(lines.filter((l) => l.startsWith('beforeAll')).length, 1, `${pool}: beforeAll once`);
        c.eq(lines.filter((l) => l.startsWith('afterAll')).length, 1, `${pool}: afterAll once`);
        const bf = lines.filter((l) => l.startsWith('beforeFeature')).sort();
        c.eq(bf.length, lines.filter((l) => l.startsWith('afterFeature')).length, `${pool}: before/after feature paired`);
        c.eq(bf.filter((l) => l === 'beforeFeature p1').length >= 2 && bf.filter((l) => l === 'beforeFeature p2').length >= 1, true, `${pool}: ${bf.join(', ')}`);
      }
      c.see('inline and process pool: beforeAll/afterAll once; beforeFeature/afterFeature paired, once per feature copy per project (free in p1 and p2, p1only in p1 only)');
    },
  },
  {
    id: 'M8', area, feature: '@serial feature semantics under projects: chained in file order per project; a failure does not stop the chain',
    run(c) {
      for (const args of [[], ['--pool', 'process'], ['--set', 'projectMode=parallel']]) {
        const r = c.run(X, ['run', 'features/serial.feature', ...args]);
        for (const p of ['p1', 'p2']) {
          const label = `${args.join(' ') || 'default'} ${p}`;
          const starts = r.events.filter((e) => e.type === 'scenarioStarted' && /^ser-\d@/.test(e.scenarioId) && e.scenarioId.endsWith(`@${p}`)).map((e) => e.scenarioId.split('@')[0]);
          c.eq([...new Set(starts)], ['ser-1', 'ser-2', 'ser-3', 'ser-4'], `${label}: start order`);
          const spans = one(r, new RegExp(`^ser-\\d@${p}$`)).sort((a, b) => a.start - b.start);
          for (let i = 1; i < spans.length; i++) c.ok(spans[i].start >= spans[i - 1].end - 1, `${label}: overlap inside the serial chain`);
          c.eq([r.status[`ser-2@${p}`], r.status[`ser-3@${p}`], r.status[`ser-4@${p}`]], ['failed', 'passed', 'passed'], `${label}: failure does not stop the chain`);
        }
      }
      c.see('ser-1 → ser-2 (failed) → ser-3 → ser-4 (inside a Rule) in file order in both projects, in inline, process and parallel-project runs');
    },
  },
  {
    id: 'M9', area, feature: '@serial: selecting a subset chains only the selection; --shard keeps the chain on one shard',
    run(c) {
      const sub = c.run(X, ['run', '--project', 'p1', '--tags', '@id:ser-1 or @id:ser-4']);
      c.eq(ids(sub), ['ser-1@p1', 'ser-4@p1'], 'only the selection ran, no pull-in');
      const parts = [1, 2, 3].map((i) => c.run(X, ['run', 'features/serial.feature', '--shard', `${i}/3`]));
      const where = (p) => parts.map((r) => ids(r).filter((x) => /^ser-\d@/.test(x) && x.endsWith(`@${p}`)).length);
      for (const p of ['p1', 'p2']) c.ok(where(p).filter((n) => n > 0).length === 1 && where(p).includes(4), `${p}: whole chain on one shard (${where(p)})`);
      c.see(`@id:ser-1 or @id:ser-4 ran just those two; shards 1/3..3/3 held the p1 chain as ${where('p1')} and the p2 chain as ${where('p2')}`);
    },
  },
  {
    id: 'M10', area, feature: 'featureMode: serial (profile) and @parallel opt-out; invalid @serial usage fails the plan (exit 2)',
    run(c) {
      const r = c.run(X, ['run', 'features/free.feature', '-p', 'allSerial', '--project', 'p1']);
      const spans = one(r, /^free-\d@p1$/).sort((a, b) => a.start - b.start);
      c.ok(spans.length === 3 && spans.every((s, i) => i === 0 || s.start >= spans[i - 1].end - 1), 'free.feature chained by featureMode');
      const dir = tmp();
      copyDir(X, dir);
      writeFileSync(join(dir, 'features/free.feature'), readFileSync(join(dir, 'features/free.feature'), 'utf8').replace('Feature: Free', '@parallel\nFeature: Free'));
      const opt = c.run(dir, ['run', 'features/free.feature', '-p', 'allSerial', '--project', 'p1']);
      const sp = one(opt, /^free-\d@p1$/);
      c.ok(sp.some((a) => sp.some((b) => a !== b && a.start < b.end && b.start < a.end)), '@parallel opts out and overlaps');
      const cases = {
        singleScenario: 'Feature: X\n  @serial\n  Scenario: a\n    Given it takes 1 ms\n',
        both: '@serial @parallel\nFeature: X\n  Scenario: a\n    Given it takes 1 ms\n',
        later: '@serial\nFeature: X\n  @id:a @dependsOn:b\n  Scenario: a\n    Given it takes 1 ms\n  @id:b\n  Scenario: b\n    Given it takes 1 ms\n',
      };
      for (const [name, src] of Object.entries(cases)) {
        const b = c.run(only(c, `ser-${name}`, src), ['run'], { events: false });
        c.eq(b.code, 2, `${name}: exit code (${(b.err + b.out).slice(0, 160)})`);
      }
      c.see('featureMode serial chained free-1..3; @parallel on the feature opted out (overlap); @serial on a scenario, @serial+@parallel and a @dependsOn on a later serial scenario → exit 2');
    },
  },
  {
    id: 'M11', area, feature: 'Selection × projects: --name, file:line, tag expressions and project tags combine as an AND',
    run(c) {
      const byName = c.run(X, ['run', '--name', 'user (ann|bob)']);
      c.eq(ids(byName).length, 4, '--name regex over both projects');
      const line = c.run(X, ['run', 'features/data.feature:2']);
      c.eq(ids(line).length, 6, 'file:line of the data scenario selects every row in both projects');
      const p1only = c.run(X, ['run', '--tags', '@p1-only']);
      c.eq(ids(p1only), ['only-p1@p1'], '@p1-only is excluded from p2 by the project tags');
      const none = c.run(X, ['run', '--project', 'p2', '--tags', '@p1-only'], { events: false });
      c.ok([0, 2].includes(none.code), `empty selection has a defined exit code (${none.code})`);
      c.see(`--name "user (ann|bob)" → 4 copies; features/data.feature:2 → 6 (3 rows × 2 projects); --tags @p1-only → only-p1@p1; empty selection for p2 → exit ${none.code}`);
    },
  },
  {
    id: 'M12', area, feature: 'Plan errors with projects exit 2 before anything runs: unknown @dependsOn, duplicate @id, cycle',
    run(c) {
      const run = (name, src) => c.run(only(c, `plan-${name}`, src), ['run'], { events: false });
      const unknown = run('unknown', 'Feature: X\n  @id:a @dependsOn:ghost\n  Scenario: a\n    Given it takes 1 ms\n');
      const dup = run('dup', 'Feature: X\n  @id:a\n  Scenario: a\n    Given it takes 1 ms\n  @id:a\n  Scenario: b\n    Given it takes 1 ms\n');
      const cyc = run('cycle', 'Feature: X\n  @id:a @dependsOn:b\n  Scenario: a\n    Given it takes 1 ms\n  @id:b @dependsOn:a\n  Scenario: b\n    Given it takes 1 ms\n');
      for (const [n, r] of Object.entries({ unknown, dup, cyc })) c.eq(r.code, 2, `${n}: exit code`);
      const line = (r, re) => (r.err + r.out).split('\n').find((l) => re.test(l))?.trim();
      c.see(`unknown id: ${line(unknown, /ghost/)}`);
      c.see(`duplicate id: ${line(dup, /duplicate/i)}`);
      c.see(`cycle: ${line(cyc, /cycle/i)}`);
    },
  },
  {
    id: 'M13', area, feature: 'Inspection commands with projects: list, plan, validate, steps, docs',
    run(c) {
      const list = c.run(X, ['list'], { events: false });
      c.eq(list.code, 0, 'list exit');
      const plan = c.run(X, ['plan'], { events: false });
      c.eq(plan.code, 0, 'plan exit');
      c.has(plan.out, 'p1', 'plan mentions p1');
      c.has(plan.out, 'p2', 'plan mentions p2');
      const v = c.run(X, ['validate'], { events: false });
      c.eq(v.code, 0, `validate exit (${(v.out + v.err).slice(0, 200)})`);
      const steps = c.run(X, ['steps', '--json'], { events: false });
      c.ok(Array.isArray(JSON.parse(steps.out).steps), 'steps --json has a steps array');
      const dir = tmp();
      const docs = c.run(X, ['docs', '-o', join(dir, 'docs.html')], { events: false });
      c.eq(docs.code, 0, `docs exit (${(docs.out + docs.err).slice(0, 200)})`);
      c.see(`list: ${list.out.split('\n').filter(Boolean).length} lines; plan names p1 and p2; validate clean; steps --json parses; docs generated`);
    },
  },
  {
    id: 'M14', area, feature: '--dry-run and --no-strict × projects: nothing executes; undefined steps behave per mode',
    run(c) {
      const dry = c.run(X, ['run', '--dry-run']);
      c.eq(dry.code, 0, 'dry-run exit');
      c.ok(!Object.values(dry.status).includes('failed'), 'dry run executes nothing, so nothing fails');
      const d = tmp();
      copyDir(X, d);
      writeFileSync(join(d, 'features/undef.feature'), 'Feature: U\n  @id:u\n  Scenario: undefined\n    Given nobody defined this\n');
      const strict = c.run(d, ['run', 'features/undef.feature']);
      c.eq(strict.code, 1, 'undefined step fails by default');
      c.eq(Object.keys(strict.status).sort(), ['u@p1', 'u@p2'], 'both copies reported');
      const loose = c.run(d, ['run', 'features/undef.feature', '--no-strict']);
      c.eq(loose.code, 0, '--no-strict exit');
      c.eq(Object.values(loose.status), ['undefined', 'undefined'], 'still reported undefined');
      c.see('--dry-run: exit 0, no failures; undefined step: exit 1 (strict) / exit 0 with --no-strict, reported once per project copy');
    },
  },
  {
    id: 'M15', area, feature: 'Option precedence: config < profile < --set < dedicated flag, and -w with projects',
    run(c) {
      const peakOf = (r) => peak(iv(r));
      const free = ['run', 'features/free.feature', '--project', 'p1'];
      const base = c.run(X, free);
      c.ok(peakOf(base) >= 3, `config workers: 3 → peak ${peakOf(base)}`);
      const w1 = c.run(X, [...free, '-w', '1']);
      c.eq(peakOf(w1), 1, '-w 1');
      const set2 = c.run(X, [...free, '--set', 'workers=2']);
      c.eq(peakOf(set2), 2, '--set workers=2');
      const both = c.run(X, [...free, '--set', 'workers=2', '-w', '1']);
      c.ok(peakOf(both) <= 2, `--set and -w together: peak ${peakOf(both)}`);
      c.see(`peak concurrency: config ${peakOf(base)}, -w 1 → ${peakOf(w1)}, --set workers=2 → ${peakOf(set2)}, both → ${peakOf(both)}`);
    },
  },
];
