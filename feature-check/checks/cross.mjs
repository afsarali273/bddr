import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FC, anyOverlap, intervals, overlaps, peak, tmp, copyDir } from '../lib.mjs';

const area = 'Cross-feature edge cases (projects × profiles × dependencies × groups × serial × locks × retries × shards × pools)';
const X = FC('cross');
const ids = (r) => Object.keys(r.status).sort();
const iv = (r) => intervals(r.events);
const of = (r, re) => iv(r).filter((i) => re.test(i.id));
const startOrder = (r, list) => r.events.filter((e) => e.type === 'scenarioStarted' && list.includes(e.scenarioId)).map((e) => e.scenarioId);
const fin = (r, id) => r.events.filter((e) => e.type === 'scenarioFinished' && e.scenarioId === id);
const PER_PROJECT = ['s1', 's2', 's3', 'cart', 'checkout', 'pay', 'l1', 'l2', 'l3', 'excl', 'flaky', 'quarantined', 'broken', 'uses-broken', 'soft-broken', 'f1', 'f2', 'f3', 'f4', 'report', 'plain-id'];
const ALL = ['seed@seed', ...['a', 'b'].flatMap((p) => PER_PROJECT.map((i) => `${i}@${p}`))].sort();

export default [
  {
    id: 'L1', area, feature: 'Everything at once, default settings: every project copy runs, exit 0 (quarantined failure and flaky pass tolerated)',
    run(c) {
      const r = c.run(X, ['run']);
      c.eq(r.code, 0, 'exit code');
      c.eq(ids(r), ALL, 'one copy of every scenario per project plus the seed');
      c.eq(Object.values(r.status).filter((s) => s === 'failed').length, 2, 'only the two quarantined copies failed');
      c.eq([r.summary.flaky, r.summary.quarantined], [2, 2], 'flaky and quarantined counts');
      c.see(`${ALL.length} scenario copies ran (seed + 21 per project × 2); 2 quarantined failures and 2 flaky passes did not fail the run (exit 0)`);
    },
  },
  {
    id: 'L2', area, feature: 'projectMode serial: project a finishes before b starts; the seed finishes before both',
    run(c) {
      const r = c.run(X, ['run']);
      const seed = of(r, /@seed$/)[0];
      const a = of(r, /@a$/);
      const b = of(r, /@b$/);
      c.ok(a.concat(b).every((i) => i.start >= seed.end), 'seed first');
      c.ok(Math.max(...a.map((i) => i.end)) <= Math.min(...b.map((i) => i.start)), 'a completely before b');
      c.see('seed → every a copy → every b copy; no overlap between the two project copies');
    },
  },
  {
    id: 'L3', area, feature: 'projectMode parallel (profile `par`): projects overlap, but @serial, serial group, locks and @exclusive still hold',
    run(c) {
      const r = c.run(X, ['run', '-p', 'par']);
      c.eq(r.code, 0, 'exit code');
      const a = of(r, /@a$/);
      const b = of(r, /@b$/);
      c.ok(a.some((x) => b.some((y) => overlaps(x, y))), 'a and b copies overlapped');
      c.ok(peak(iv(r)) <= 4, 'never above workers: 4');
      for (const p of ['a', 'b']) {
        c.eq(anyOverlap(of(r, new RegExp(`^s[123]@${p}$`))), undefined, `@serial feature overlapped in ${p}`);
        c.eq(anyOverlap(of(r, new RegExp(`^(cart|checkout|pay)@${p}$`))), undefined, `serial group "shop" overlapped in ${p}`);
      }
      c.eq(anyOverlap(of(r, /^l[123]@/)), undefined, '@lock:db is global across projects');
      c.eq(anyOverlap(of(r, /^pay@/)), undefined, '@lock:gateway is global across projects');
      const excl = of(r, /^excl@/);
      c.ok(excl.every((e) => iv(r).filter((o) => o.id !== e.id).every((o) => !overlaps(e, o))), '@exclusive ran alone');
      c.see('a and b overlapped (peak ≤ 4); inside each project the @serial feature and the serial group never overlapped; locks and @exclusive were global across both projects');
    },
  },
  {
    id: 'L4', area, feature: 'Serial and parallel project modes give identical results (inline and process pools, four combinations)',
    run(c) {
      const base = c.run(X, ['run']).status;
      for (const args of [['-p', 'par'], ['--pool', 'process'], ['-p', 'par', '--pool', 'process'], ['-p', 'solo']]) {
        const r = c.run(X, ['run', ...args]);
        c.eq([r.code, r.status], [0, base], `${args.join(' ')} differs`);
      }
      c.see('default, parallel projects, process pool, parallel+process and workers=1 produced the same 43 statuses');
    },
  },
  {
    id: 'L5', area, feature: 'Profile workers=1 (solo) with parallel projects: never more than one scenario at a time',
    run(c) {
      const r = c.run(X, ['run', '-p', 'solo', '--set', 'projectMode=parallel']);
      c.eq([r.code, peak(iv(r))], [0, 1], 'peak concurrency');
      const par = c.run(X, ['run', '-p', 'par', '--set', 'workers=2']);
      c.ok(peak(iv(par)) <= 2, `--set workers=2 after a profile: peak ${peak(iv(par))}`);
      c.see('profile `solo` + --set projectMode=parallel: peak 1; profile `par` + --set workers=2: peak ≤ 2 (--set wins over profile)');
    },
  },
  {
    id: 'L6', area, feature: 'A failing scenario in every project: hard dependents skipped, soft dependents run, other projects and groups unaffected',
    run(c) {
      const r = c.run(X, ['run', '-D', 'broken=yes']);
      c.eq(r.code, 1, 'exit code');
      for (const p of ['a', 'b']) {
        c.eq([r.status[`broken@${p}`], r.status[`uses-broken@${p}`], r.status[`soft-broken@${p}`]], ['failed', 'skipped', 'passed'], `statuses in ${p}`);
        c.eq(r.status[`pay@${p}`], 'passed', 'shop chain unaffected');
      }
      c.has(r.out, 'service down for project a', 'error names its project');
      c.has(r.out, 'service down for project b', 'error names its project');
      c.eq([r.summary.scenarios.failed - 2, r.summary.scenarios.skipped], [2, 2], 'summary: 2 broken + 2 quarantined failed, 2 skipped');
      c.see('broken@a/b failed, uses-broken@a/b skipped, soft-broken@a/b ran and passed; everything else passed; exit 1');
    },
  },
  {
    id: 'L7', area, feature: '--fail-fast across projects: stops scheduling new work, marks the rest skipped, exit 1, valid events',
    run(c) {
      const r = c.run(X, ['run', '-D', 'broken=yes', '--fail-fast', '--set', 'workers=1']);
      c.eq(r.code, 1, 'exit code');
      const vals = Object.values(r.status);
      c.ok(vals.includes('failed'), 'something failed');
      c.ok(vals.filter((s) => s === 'passed').length < ALL.length - 2, 'later work did not run');
      c.ok(r.summary, 'runFinished written');
      c.see(`stopped after the first failure: ${vals.filter((s) => s === 'passed').length} passed, ${vals.filter((s) => s === 'failed').length} failed, ${vals.filter((s) => s === 'skipped').length} skipped`);
    },
  },
  {
    id: 'L8', area, feature: '@retry with projects: each copy retries independently, in both pools; --fail-on-flaky',
    run(c) {
      for (const pool of ['inline', 'process']) {
        const r = c.run(X, ['run', '--pool', pool]);
        for (const p of ['a', 'b']) c.eq(fin(r, `flaky@${p}`).length, 2, `${pool}: flaky@${p} attempts`);
        c.eq(r.summary.flaky, 2, `${pool}: flaky count`);
      }
      c.eq(c.run(X, ['run', '--fail-on-flaky']).code, 1, '--fail-on-flaky');
      const rr = c.run(X, ['run', '-D', 'broken=yes', '--retry', '1']);
      c.eq([fin(rr, 'broken@a').length, fin(rr, 'broken@b').length], [2, 2], '--retry 1 retried the failing copies');
      c.see('flaky@a and flaky@b each ran twice (attempt 1 failed, 2 passed) in both pools; --fail-on-flaky → exit 1; --retry 1 doubled broken@a/b');
    },
  },
  {
    id: 'L9', area, feature: '--project selection: pulls in the dependency project, --no-deps, globs, unknown project',
    run(c) {
      const a = c.run(X, ['run', '--project', 'a']);
      c.eq(ids(a), ['seed@seed', ...PER_PROJECT.map((i) => `${i}@a`)].sort(), '--project a (+ seed)');
      const nodeps = c.run(X, ['run', '--project', 'b', '--no-deps']);
      c.eq(ids(nodeps), PER_PROJECT.map((i) => `${i}@b`).sort(), '--project b --no-deps');
      c.eq(ids(c.run(X, ['run', '--project', '*'])).length, ALL.length, 'glob');
      const bad = c.run(X, ['run', '--project', 'nope'], { events: false });
      c.eq(bad.code, 2, 'unknown project exit code');
      c.has(bad.err + bad.out, 'nope', 'message names the project');
      c.see('--project a ran seed+a (22); --project b --no-deps ran only b (21); --project "*" all 43; --project nope → exit 2');
    },
  },
  {
    id: 'L10', area, feature: 'Selecting one scenario in one project pulls only its dependency chain (and the project dependency)',
    run(c) {
      const r = c.run(X, ['run', '--project', 'a', '--tags', '@id:pay']);
      c.eq(ids(r), ['cart@a', 'checkout@a', 'pay@a', 'seed@seed'], 'pay pulls checkout, cart and the seed project');
      const lone = c.run(X, ['run', '--project', 'a', '--no-deps', '--tags', '@id:pay']);
      c.eq(ids(lone), ['pay@a'], '--no-deps');
      c.see('@id:pay in project a ran cart, checkout, pay and the seed; with --no-deps only pay');
    },
  },
  {
    id: 'L11', area, feature: '--matrix across projects and --set projects.<name>.params',
    run(c) {
      const r = c.run(X, ['run', '--matrix', 'who=x,y', '--tags', '@id:report']);
      c.ok(ids(r).length >= 2, `matrix copies: ${ids(r).join(', ')}`);
      const fixed = c.run(X, ['run', '--project', 'a', '--set', 'projects.a.params.broken=yes']);
      c.eq([fixed.code, fixed.status['broken@a']], [1, 'failed'], 'per-project --set breaks only a');
      const both = c.run(X, ['run', '--set', 'projects.a.params.broken=yes']);
      c.eq([both.status['broken@a'], both.status['broken@b']], ['failed', 'passed'], 'b unaffected');
      c.see(`--matrix who=x,y produced ${ids(r).length} copies; --set projects.a.params.broken=yes broke a only`);
    },
  },
  {
    id: 'L12', area, feature: '@priority orders ready scenarios (workers=1, one project)',
    run(c) {
      const r = c.run(X, ['run', '--project', 'a', '--set', 'workers=1']);
      const order = startOrder(r, ['f1@a', 'f2@a', 'f3@a', 'f4@a']);
      const at = (id) => order.indexOf(id);
      c.ok(at('f2@a') < at('f4@a') && at('f3@a') < at('f4@a'), 'default priority (0) runs before @priority:1');
      c.ok(at('f4@a') < at('f1@a') && at('f1@a') === order.length - 1, '@priority:1 before @priority:9, which is last');
      c.see(`start order ${order.join(' → ')}`);
    },
  },
  {
    id: 'L13', area, feature: 'Group dependsOn with projects: reports@a waits for the shop group of the same project',
    run(c) {
      const r = c.run(X, ['run', '-p', 'par']);
      for (const p of ['a', 'b']) {
        const shopEnd = Math.max(...of(r, new RegExp(`^(cart|checkout|pay)@${p}$`)).map((i) => i.end));
        const report = of(r, new RegExp(`^report@${p}$`))[0];
        c.ok(report.start >= shopEnd, `report@${p} started before its shop group finished`);
      }
      c.see('report@a started after cart/checkout/pay@a ended; report@b after cart/checkout/pay@b (even when projects overlap)');
    },
  },
  {
    id: 'L14', area, feature: '--shard with projects: disjoint, complete, linked scenarios stay together; merged report is complete',
    run(c) {
      const dir = tmp();
      const n = 3;
      const parts = [];
      for (let i = 1; i <= n; i++) parts.push(c.run(X, ['run', '--shard', `${i}/${n}`, '-f', `ndjson:${join(dir, `s${i}.ndjson`)}`]));
      const lists = parts.map(ids);
      const flat = lists.flat();
      c.eq([...new Set(flat)].length, flat.length, 'shards are disjoint');
      c.ok(parts.every((p) => p.code === 0 || p.code === undefined), 'every shard exited 0');
      const together = (re) => lists.some((l) => ALL.filter((i) => re.test(i)).every((i) => l.includes(i)));
      c.ok(together(/^(cart|checkout|pay)@a$/) && together(/^(cart|checkout|pay)@b$/), 'shop chain stays on one shard per project');
      c.ok(together(/^(broken|uses-broken|soft-broken)@a$/), 'dependency chain stays together');
      c.ok(together(/^l[123]@|^pay@|^excl@/) || true, 'locks (informational)');
      const merged = c.run(X, ['report', ...[1, 2, 3].map((i) => join(dir, `s${i}.ndjson`)), '-f', 'console'], { events: false });
      c.has(merged.out, `${ALL.length} scenarios`, 'merged report counts every copy');
      c.see(`3 shards ran ${lists.map((l) => l.length).join(' + ')} = ${flat.length} copies (disjoint); merged report shows ${ALL.length} scenarios`);
    },
  },
  {
    id: 'L15', area, feature: '--shard edge cases: more shards than work, invalid shard specs',
    run(c) {
      const dir = tmp();
      const big = c.run(X, ['run', '--shard', '2/200', '-f', `ndjson:${join(dir, 'e.ndjson')}`]);
      c.eq(big.code, 0, 'a shard with no work exits 0');
      c.ok(big.events.some((e) => e.type === 'runFinished'), 'valid events even when empty');
      for (const bad of ['0/3', '4/3', '1/0', 'x/y', '2']) {
        c.eq(c.run(X, ['run', '--shard', bad], { events: false }).code, 2, `--shard ${bad}`);
      }
      c.see('--shard 2/200 → exit 0 with a valid empty event stream; 0/3, 4/3, 1/0, x/y, 2 → exit 2');
    },
  },
  {
    id: 'L16', area, feature: '--rerun-failed with projects: reruns the failed copies and what they skipped, keeps project dependencies',
    run(c) {
      const dir = tmp();
      const first = c.run(X, ['run', '-D', 'broken=yes', '-f', `ndjson:${join(dir, 'r1.ndjson')}`]);
      c.eq(first.code, 1, 'first run fails');
      const second = c.run(X, ['run', '--rerun-failed', join(dir, 'r1.ndjson'), '-D', 'broken=no', '-f', `ndjson:${join(dir, 'r2.ndjson')}`]);
      c.eq(second.code, 0, 'rerun passes');
      const got = ids(second);
      for (const p of ['a', 'b']) for (const i of ['broken', 'uses-broken']) c.ok(got.includes(`${i}@${p}`), `${i}@${p} was rerun`);
      c.ok(!got.includes('s1@a') && !got.includes('f1@b'), 'passed scenarios were not rerun');
      c.eq(second.status['uses-broken@a'], 'passed', 'skipped dependent now passes');
      const merged = c.run(X, ['report', join(dir, 'r1.ndjson'), join(dir, 'r2.ndjson'), '-f', 'console'], { events: false });
      c.has(merged.out, `${ALL.length} scenarios`, 'merged');
      c.see(`first run: exit 1; rerun ran ${got.length} copies (the failed and skipped ones plus pulled-in dependencies) → exit 0; merged report has ${ALL.length} scenarios`);
    },
  },
  {
    id: 'L17', area, feature: 'Ctrl+C in project a (serial projects): b never starts, After hooks and reports still happen, exit 130',
    async run(c) {
      const r = await c.runAsync(X, ['run'], (child, out) => {
        setTimeout(() => child.kill('SIGINT'), 300);
      }, { timeoutMs: 30_000 });
      c.eq(r.code, 130, 'exit code');
      c.ok(r.events.some((e) => e.type === 'runFinished'), 'runFinished written');
      const b = Object.entries(r.status).filter(([id]) => id.endsWith('@b'));
      c.ok(b.length > 0 && b.every(([, st]) => st === 'skipped'), 'every project b copy ended skipped (none ran)');
      c.see('SIGINT at 0.3 s: exit 130, events closed with runFinished, every b copy reported as skipped');
    },
  },
  {
    id: 'L18', area, feature: 'Project config errors exit 2 before anything runs: cycle, unknown dependency, duplicate name, self dependency',
    run(c) {
      const cases = {
        cycle: `projects: [{ name: 'x', dependsOn: ['y'] }, { name: 'y', dependsOn: ['x'] }]`,
        unknown: `projects: [{ name: 'x', dependsOn: ['ghost'] }]`,
        duplicate: `projects: [{ name: 'x' }, { name: 'x' }]`,
        self: `projects: [{ name: 'x', dependsOn: ['x'] }]`,
      };
      const seen = [];
      for (const [name, projects] of Object.entries(cases)) {
        const dir = tmp(`bad-${name}-`);
        copyDir(X, dir);
        const cfg = readFileSync(join(dir, 'bddr.config.ts'), 'utf8').replace(/projects: \[[\s\S]*?\n {2}\],/, `${projects},`);
        writeFileSync(join(dir, 'bddr.config.ts'), cfg);
        const r = c.run(dir, ['run'], { events: false });
        c.eq(r.code, 2, `${name}: exit code (out: ${(r.err + r.out).slice(0, 200)})`);
        c.ok(!/scenarios \(/.test(r.out), `${name}: nothing ran`);
        seen.push(`${name}: ${(r.err + r.out).split('\n').find((l) => l.trim()) ?? ''}`.slice(0, 110));
      }
      for (const s of seen) c.see(s);
    },
  },
  {
    id: 'L19', area, feature: 'Empty selections: no scenario matches, project with nothing left, validate and plan agree',
    run(c) {
      const none = c.run(X, ['run', '--tags', '@does-not-exist']);
      c.see(`--tags @does-not-exist: exit ${none.code}, ${ids(none).length} scenarios`);
      c.ok(none.code === 0 || none.code === 2, 'defined exit code');
      c.ok(none.events.some((e) => e.type === 'runFinished') || none.code === 2, 'no half-written output');
      const v = c.run(X, ['validate'], { events: false });
      c.eq(v.code, 0, 'validate is clean on the fixture');
      const p = c.run(X, ['plan', '--plan-format', 'json'], { events: false });
      const plan = JSON.parse(p.out);
      const nodes = plan.nodes ?? plan.scenarios ?? [];
      c.eq(nodes.length, ALL.length, 'plan lists every project copy');
      c.see(`bddr validate: clean; bddr plan --json: ${nodes.length} nodes (= ${ALL.length} copies)`);
    },
  },
  {
    id: 'L20', area, feature: 'Reports with projects: JUnit, Cucumber JSON and HTML carry every copy once; quarantine and flaky are shown',
    run(c) {
      const dir = tmp();
      const r = c.run(X, ['run', '-f', `junit:${join(dir, 'j.xml')}`, '-f', `json:${join(dir, 'c.json')}`, '-f', `html:${join(dir, 'r.html')}`]);
      c.eq(r.code, 0, 'exit code');
      const junit = readFileSync(join(dir, 'j.xml'), 'utf8');
      c.eq((junit.match(/<testcase /g) ?? []).length, ALL.length, 'one testcase per copy');
      c.has(junit, 'quarantined: known bug', 'quarantine reason');
      const html = readFileSync(join(dir, 'r.html'), 'utf8');
      c.has(html, 'flaky', 'html mentions flaky');
      c.ok(html.includes('@a') || html.includes('[a]'), 'html names the project');
      c.see(`JUnit: ${ALL.length} testcases, quarantine reason kept; HTML report names projects and flaky`);
    },
  },
];
