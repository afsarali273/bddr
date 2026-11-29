import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { intervals, miniProject, peak, tmp } from '../lib.mjs';

const area = 'Edge cases: rerun, shard, matrix, options, group failure policy, families, time budgets, signals, odd input, volume';
const ids = (r) => Object.keys(r.status).sort();
const feat = (name, body) => ({ [`features/${name}.feature`]: body });
const ok1 = (n, extra = '') => `  @id:${n}${extra ? ` ${extra}` : ''}\n  Scenario: ${n}\n    Given ok\n`;
const out = (r) => `${r.out}${r.err}`;

export default [
  {
    id: 'N1', area, feature: '--rerun-failed edge cases: flaky pass is not rerun, corrupt/missing/empty event files exit 2, quarantine and skipped handling',
    run(c) {
      const dir = miniProject({
        ...feat('a', `Feature: A\n  @id:flaky @retry:1\n  Scenario: flaky\n    Then the first attempt fails\n${ok1('fine')}  @id:bad\n  Scenario: bad\n    Given it fails\n  @id:dep @dependsOn:bad\n  Scenario: dep\n    Given ok\n  @id:q @quarantine\n  Scenario: q\n    Given it fails\n`),
      });
      const keep = join(tmp(), 'r1.ndjson');
      const first = c.run(dir, ['run', '-f', `ndjson:${keep}`]);
      c.eq(first.code, 1, 'first run fails (bad)');
      const again = c.run(dir, ['run', '--rerun-failed', keep]);
      c.eq(ids(again), ['bad', 'dep', 'q'].sort(), 'reruns failed, skipped dependent and quarantined failure; not the flaky pass or the clean one');
      const missing = c.run(dir, ['run', '--rerun-failed', join(tmp(), 'nope.ndjson')], { events: false });
      c.eq(missing.code, 2, 'missing file');
      const empty = join(tmp(), 'empty.ndjson');
      writeFileSync(empty, '');
      const em = c.run(dir, ['run', '--rerun-failed', empty], { events: false });
      c.see(`empty event file: exit ${em.code} (${out(em).split('\n').find((l) => l.trim())?.trim().slice(0, 100) ?? 'no output'})`);
      c.ok([0, 2].includes(em.code), 'empty file has a defined outcome');
      const bad = join(tmp(), 'bad.ndjson');
      writeFileSync(bad, '{not json\n');
      const corrupt = c.run(dir, ['run', '--rerun-failed', bad], { events: false });
      c.eq(corrupt.code, 2, 'corrupt file');
      c.see('rerun selected bad, dep (skipped) and q (quarantined failure) but not the flaky pass or the clean scenario; a missing or corrupt event file exits 2');
    },
  },
  {
    id: 'N2', area, feature: '--rerun-failed after a sharded run, and --shard combined with --rerun-failed',
    run(c) {
      const feats = {};
      for (let i = 1; i <= 6; i++) Object.assign(feats, feat(`f${i}`, `Feature: F${i}\n  @id:s${i}\n  Scenario: s${i}\n    Given ${i % 2 ? 'it fails' : 'ok'}\n`));
      const dir = miniProject(feats);
      const d = tmp();
      for (const i of [1, 2]) c.run(dir, ['run', '--shard', `${i}/2`, '-f', `ndjson:${join(d, `s${i}.ndjson`)}`]);
      const merged = c.run(dir, ['report', join(d, 's1.ndjson'), join(d, 's2.ndjson'), '-f', 'ndjson:' + join(d, 'all.ndjson')], { events: false });
      const re = c.run(dir, ['run', '--rerun-failed', join(d, 'all.ndjson')]);
      c.eq(ids(re), ['s1', 's3', 's5'], 'rerun of the merged shards');
      const a = c.run(dir, ['run', '--rerun-failed', join(d, 'all.ndjson'), '--shard', '1/2']);
      const b = c.run(dir, ['run', '--rerun-failed', join(d, 'all.ndjson'), '--shard', '2/2']);
      c.eq([...ids(a), ...ids(b)].sort(), ['s1', 's3', 's5'], 'shards of a rerun partition the failures');
      c.eq(ids(a).filter((x) => ids(b).includes(x)), [], 'disjoint');
      c.see(`merged shard reports → rerun ran ${ids(re).join(', ')}; --shard 1/2 and 2/2 of that rerun covered them without overlap (${ids(a)} | ${ids(b)})`);
    },
  },
  {
    id: 'N3', area, feature: '--matrix with two axes (cartesian), bad matrix syntax, duplicate axis',
    run(c) {
      const dir = miniProject({ ...feat('m', `Feature: M\n${ok1('one')}`) });
      const r = c.run(dir, ['run', '--matrix', 'browser=a,b', '--matrix', 'os=x,y,z']);
      c.eq(ids(r).length, 6, '2 × 3 combinations');
      for (const bad of ['browser', '=a,b', 'browser=']) c.eq(c.run(dir, ['run', '--matrix', bad], { events: false }).code, 2, `--matrix ${bad}`);
      c.see(`--matrix browser=a,b --matrix os=x,y,z → ${ids(r).length} copies (${ids(r).slice(0, 2).join(', ')} …); malformed matrix specs exit 2`);
    },
  },
  {
    id: 'N4', area, feature: 'Transitive project dependencies: --project c pulls in b and a; a failing project skips everything downstream',
    run(c) {
      const dir = miniProject(
        { ...feat('x', `Feature: X\n  @id:one\n  Scenario: one\n    Given ok\n  @id:bad @fails\n  Scenario: bad\n    Given it fails\n`) },
        `projects: [{ name: 'a', tags: '@id:one' }, { name: 'b', dependsOn: ['a'], tags: '@id:one' }, { name: 'c', dependsOn: ['b'], tags: '@id:one' }, { name: 'z', tags: '@id:one' }],`,
      );
      c.eq(ids(c.run(dir, ['run', '--project', 'c'])), ['one@a', 'one@b', 'one@c'], 'transitive pull-in');
      c.eq(ids(c.run(dir, ['run', '--project', 'c', '--no-deps'])), ['one@c'], '--no-deps');
      const dir2 = miniProject(
        { ...feat('x', `Feature: X\n  @id:one\n  Scenario: one\n    Given it fails\n`) },
        `projects: [{ name: 'a' }, { name: 'b', dependsOn: ['a'] }, { name: 'c', dependsOn: ['b'] }, { name: 'z' }],`,
      );
      const f = c.run(dir2, ['run']);
      c.eq([f.status['one@a'], f.status['one@b'], f.status['one@c'], f.status['one@z']], ['failed', 'skipped', 'skipped', 'failed'], 'failure skips downstream projects only');
      c.see('--project c ran a, b, c; --no-deps ran c only; a failing in project a skipped b and c but not the independent project z');
    },
  },
  {
    id: 'N5', area, feature: 'Group failure policy × projects: onDependencyFailure skip (default) and run',
    run(c) {
      const feats = feat('g', `Feature: G\n  @id:first @group:early\n  Scenario: first\n    Given it fails\n  @id:second @group:late\n  Scenario: second\n    Given ok\n`);
      const proj = `projects: [{ name: 'p' }, { name: 'q' }],`;
      const skip = c.run(miniProject(feats, `groups: { early: {}, late: { dependsOn: ['early'] } }, ${proj}`), ['run']);
      c.eq([skip.status['second@p'], skip.status['second@q']], ['skipped', 'skipped'], 'default: skipped');
      const run = c.run(miniProject(feats, `groups: { early: {}, late: { dependsOn: ['early'], onDependencyFailure: 'run' } }, ${proj}`), ['run']);
      c.eq([run.status['second@p'], run.status['second@q']], ['passed', 'passed'], 'onDependencyFailure: run');
      c.eq(run.code, 1, 'the failing group still fails the run');
      c.see('late group skipped when early failed (default); with onDependencyFailure: "run" it ran and passed in both projects; exit stayed 1');
    },
  },
  {
    id: 'N6', area, feature: 'Dependencies on outline families, quarantined and flaky scenarios, across projects',
    run(c) {
      const dir = miniProject(
        {
          ...feat('o', `Feature: O\n  @id:row\n  Scenario Outline: row <n>\n    Given ok\n    Examples:\n      | n |\n      | 1 |\n      | 2 |\n  @id:after-rows @dependsOn:row\n  Scenario: after all rows\n    Given ok\n  @id:q @quarantine\n  Scenario: q\n    Given it fails\n  @id:after-q @dependsOn:q\n  Scenario: after q\n    Given ok\n  @id:fl @retry:1\n  Scenario: fl\n    Then the first attempt fails\n  @id:after-fl @dependsOn:fl\n  Scenario: after fl\n    Given ok\n`),
        },
        `projects: [{ name: 'p' }, { name: 'q' }],`,
      );
      const r = c.run(dir, ['run']);
      c.eq(r.code, 0, 'quarantined failure does not fail the build');
      c.eq([r.status['after-rows@p'], r.status['after-q@p'], r.status['after-fl@p']], ['passed', 'skipped', 'passed'], 'family dep passes, quarantined failure still skips dependents, flaky pass releases dependents');
      const only = c.run(dir, ['run', '--project', 'p', '--tags', '@id:after-rows']);
      c.eq(ids(only), ['after-rows@p', 'row[1]@p', 'row[2]@p'], 'selecting a dependent pulls in the whole family');
      c.see('after-rows waited for both rows; after-q skipped (quarantined failure); after-fl ran (flaky pass); selecting after-rows pulled row[1] and row[2]');
    },
  },
  {
    id: 'N7', area, feature: 'Malformed options are usage errors (exit 2) with a message, never a crash or a silent default',
    run(c) {
      const dir = miniProject({ ...feat('m', `Feature: M\n${ok1('one')}`) });
      const cases = [
        ['--set', 'workers=abc'], ['--set', 'workers=0'], ['--set', 'workers=-1'], ['-w', '0'], ['-w', 'x'], ['--set', 'noequals'], ['--shard', '1/2/3'],
        ['--retry', '-1'], ['--timeout', 'abc'], ['--pool', 'bogus'], ['-f', 'nosuchreporter'], ['--log-level', 'loud'], ['--run-timeout', 'soon'],
      ];
      const lines = [];
      for (const args of cases) {
        const r = c.run(dir, ['run', ...args], { events: false });
        lines.push(`${args.join(' ')} → ${r.code}`);
        c.eq(r.code, 2, `bddr run ${args.join(' ')} (${out(r).split('\n').find((l) => l.trim())?.slice(0, 120)})`);
        c.ok(!/at .*\.(js|ts):\d+/.test(out(r)), `${args.join(' ')} printed a stack trace`);
      }
      c.see(lines.join('; '));
    },
  },
  {
    id: 'N8', area, feature: 'Run timeout across projects (serial and parallel): remaining scenarios are skipped, run fails once, events closed',
    run(c) {
      const feats = feat('t', `Feature: T\n  @id:t1\n  Scenario: t1\n    Given it takes 300 ms\n  @id:t2\n  Scenario: t2\n    Given it takes 300 ms\n  @id:t3\n  Scenario: t3\n    Given it takes 300 ms\n`);
      for (const mode of ['serial', 'parallel']) {
        const dir = miniProject(feats, `workers: 1, projectMode: '${mode}', projects: [{ name: 'p' }, { name: 'q' }],`);
        const r = c.run(dir, ['run', '--run-timeout', '500ms']);
        c.eq(r.code, 1, `${mode}: exit`);
        const st = Object.values(r.status);
        c.ok(st.includes('skipped') && st.length === 6, `${mode}: ${st}`);
        c.ok(r.events.some((e) => e.type === 'runFinished'), `${mode}: runFinished written`);
        c.see(`${mode} projects: ${st.filter((s) => s === 'passed').length} passed, ${st.filter((s) => s === 'failed').length} failed, ${st.filter((s) => s === 'skipped').length} skipped after --run-timeout 500ms`);
      }
    },
  },
  {
    id: 'N9', area, feature: 'SIGINT and SIGTERM during a run (process pool) both stop cleanly: events closed, worker processes gone, prompt exit',
    async run(c) {
      if (process.platform === 'win32') c.skip('POSIX signals');
      const dir = miniProject(
        { ...feat('s', `Feature: S\n  @id:slow\n  Scenario: slow\n    Given it takes 5000 ms\n${ok1('after')}`) },
        `workers: 2, pool: 'process',`,
      );
      for (const sig of ['SIGINT', 'SIGTERM']) {
        const r = await c.runAsync(dir, ['run'], (child) => setTimeout(() => child.kill(sig), 1200), { timeoutMs: 20_000 });
        c.ok([130, 143].includes(r.code), `${sig}: exit ${r.code}`);
        c.ok(r.events.some((e) => e.type === 'runFinished'), `${sig}: events closed`);
        const pids = r.events.filter((e) => e.type === 'workerStarted').map((e) => e.pid);
        c.ok(pids.length > 0, `${sig}: worker processes were started`);
        await new Promise((resolve) => setTimeout(resolve, 300));
        const alive = pids.filter((pid) => { try { process.kill(pid, 0); return true; } catch { return false; } });
        c.eq(alive, [], `${sig}: worker processes still alive after the run ended`);
        c.see(`${sig} while a 5 s step ran in a worker process: exit ${r.code}, run closed with runFinished in ${(r.ms / 1000).toFixed(1)} s`);
        c.ok(r.ms < 10_000, `${sig}: stopped promptly (${r.ms} ms)`);
      }
    },
  },
  {
    id: 'N10', area, feature: 'Odd input: spaces and unicode in paths and names, empty feature file, feature without scenarios, no step files',
    run(c) {
      const dir = miniProject({
        ...feat('with space', `Feature: Ünïcödé 日本語\n  @id:uni @émoji-tag\n  Scenario: Zażółć gęślą jaźń — 🚀\n    Given ok\n`),
        ...feat('empty', ''),
        ...feat('nothing', 'Feature: Nothing here\n'),
        ...feat('only-bg', 'Feature: BG only\n  Background:\n    Given ok\n'),
      });
      const r = c.run(dir, ['run']);
      c.eq([r.code, ids(r)], [0, ['uni']], 'only the real scenario ran');
      const list = c.run(dir, ['list'], { events: false });
      c.has(list.out, 'uni', 'list shows it');
      const dir2 = miniProject({ ...feat('x', `Feature: X\n${ok1('one')}`), 'steps/s.mjs': '' });
      const nosteps = c.run(dir2, ['run']);
      c.eq(nosteps.code, 1, 'no step definitions → undefined step, strict fail');
      c.see('unicode names, a path with a space, an empty file, a feature without scenarios and a Background-only feature: only the real scenario ran (exit 0); empty step files → undefined steps (exit 1)');
    },
  },
  {
    id: 'N11', area, feature: 'Volume: 300 outline rows × 2 projects, inline and process pools, counts and exit codes agree',
    run(c) {
      const rows = Array.from({ length: 300 }, (_, i) => `      | ${i + 1} |`).join('\n');
      const dir = miniProject(
        { ...feat('big', `Feature: Big\n  Scenario Outline: row <n>\n    Given ok\n    Examples:\n      | n |\n${rows}\n`) },
        `workers: 4, projects: [{ name: 'p' }, { name: 'q' }],`,
      );
      const a = c.run(dir, ['run']);
      const b = c.run(dir, ['run', '--pool', 'process']);
      c.eq([a.code, b.code], [0, 0], 'exit codes');
      c.eq([Object.keys(a.status).length, Object.keys(b.status).length], [600, 600], 'every row ran in both projects');
      c.ok(a.ms < 60_000 && b.ms < 120_000, `durations ${a.ms} / ${b.ms} ms`);
      c.see(`600 scenario copies: inline ${(a.ms / 1000).toFixed(1)} s, process pool ${(b.ms / 1000).toFixed(1)} s, both exit 0`);
    },
  },
];
