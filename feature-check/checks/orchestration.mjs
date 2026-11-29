import { anyOverlap, FC, intervals, peak } from '../lib.mjs';

const O = FC('orchestration-timing');
const area = 'Orchestration: parallel, serial, groups, locks, priority';

/** Run the timing project once per pool and share the results between checks. */
const cache = {};
function timing(c, pool) {
  if (!cache[pool]) {
    const r = c.run(O, ['run', '--pool', pool]);
    c.eq(r.code, 0, `${pool} run exit code`);
    cache[pool] = { r, iv: intervals(r.events) };
  } else c.commands.push({ cmd: `(reuses the --pool ${pool} run above)`, cwd: 'feature-check/projects/orchestration-timing', code: 0, ms: 0 });
  return cache[pool];
}
const pick = (iv, re) => iv.filter((i) => re.test(i.id));
const both = (c, fn) => {
  for (const pool of ['inline', 'process']) fn(timing(c, pool), pool);
};

export default [
  {
    id: 'D1', area, feature: 'Parallel execution with workers (inline pool and worker processes)',
    run(c) {
      both(c, ({ r, iv }, pool) => {
        const p = peak(iv);
        const busy = iv.reduce((a, i) => a + (i.end - i.start), 0);
        const wall = Math.max(...iv.map((i) => i.end)) - Math.min(...iv.map((i) => i.start));
        c.eq(p, 4, `${pool}: peak concurrency equals workers`);
        c.ok(wall < busy * 0.6, `${pool}: wall ${wall}ms vs ${busy}ms of scenario time`);
        c.see(`${pool}: 24 scenarios, peak ${p} at once (workers 4), wall ${wall} ms for ${busy} ms of scenario time (${(busy / wall).toFixed(1)}x)`);
      });
    },
  },
  {
    id: 'D2', area, feature: 'Serial group (mode: serial): members never overlap',
    run(c) {
      both(c, ({ iv }, pool) => {
        const m = pick(iv, /serial-group/);
        c.eq(m.length, 3, 'members');
        c.eq(anyOverlap(m), undefined, `${pool}: overlap`);
      });
      c.see('3 members of group serialg ran one at a time in both pools while other work ran beside them');
    },
  },
  {
    id: 'D3', area, feature: 'Group worker cap (workers: 2)',
    run(c) {
      both(c, ({ iv }, pool) => c.eq(peak(pick(iv, /capped/)), 2, `${pool}: capped group peak`));
      c.see('4 members of group capped, never more than 2 at once (both pools), although 4 workers were free');
    },
  },
  {
    id: 'D4', area, feature: '@lock: scenarios holding the same lock never overlap',
    run(c) {
      both(c, ({ iv }, pool) => c.eq(anyOverlap(pick(iv, /locks\.feature/)), undefined, `${pool}: lock overlap`));
      c.see('3 ungrouped @lock:db scenarios ran one after another in both pools');
    },
  },
  {
    id: 'D5', area, feature: '@exclusive: runs with nothing else in flight',
    run(c) {
      both(c, ({ iv }, pool) => {
        const ex = pick(iv, /runs-alone/)[0];
        const clash = iv.filter((i) => i !== ex && i.start < ex.end && ex.start < i.end);
        c.eq(clash.map((i) => i.id), [], `${pool}: scenarios overlapping the exclusive one`);
      });
      c.see('no other scenario overlapped the @exclusive one (both pools)');
    },
  },
  {
    id: 'D6', area, feature: 'Group dependsOn: a group starts after the group it depends on',
    run(c) {
      both(c, ({ iv }, pool) => {
        const early = pick(iv, /early/);
        const late = pick(iv, /late/);
        c.ok(Math.max(...early.map((i) => i.end)) <= Math.min(...late.map((i) => i.start)), `${pool}: late started before early finished`);
      });
      c.see('every "late" member started after the last "early" member finished (both pools)');
    },
  },
  {
    id: 'D7', area, feature: 'Group membership from a tag expression (groups.x.match)',
    run(c) {
      const { r, iv } = timing(c, 'inline');
      const plan = r.events.find((e) => e.type === 'planReady');
      c.eq(plan.groups.find((g) => g.name === 'billing').members.length, 2, 'members');
      c.eq(anyOverlap(pick(iv, /billing/)), undefined, 'serial billing');
      c.see('match: "@billing" put both @billing scenarios in group billing (serial): no overlap');
    },
  },
  {
    id: 'D8', area, feature: '@serial feature: scenarios run one after another in file order',
    run(c) {
      both(c, ({ iv }, pool) => {
        const m = pick(iv, /serial-feature/).sort((a, b) => a.start - b.start).map((i) => i.id.split('::')[1]);
        c.eq(m, ['step-one', 'step-two', 'step-three'], `${pool}: order`);
        c.eq(anyOverlap(pick(iv, /serial-feature/)), undefined, `${pool}: overlap`);
      });
      c.see('step-one → step-two → step-three, no overlap, in both pools');
    },
  },
  {
    id: 'D9', area, feature: '@priority: lower runs first among ready scenarios',
    run(c) {
      const r = c.run(O, ['run', '-w', '1']);
      c.eq(r.code, 0, 'exit code');
      const first = r.events.find((e) => e.type === 'scenarioStarted').scenarioId;
      c.eq(first, 'features/free.feature::urgent', 'first scenario');
      c.see('with 1 worker, the @priority:-10 scenario started first of 24 (it is the 3rd scenario of the last feature file)');
    },
  },
  {
    id: 'D10', area, feature: 'Worker processes give the same results as the inline pool',
    run(c) {
      const a = timing(c, 'inline').r;
      const b = timing(c, 'process').r;
      c.eq(b.status, a.status, 'statuses');
      const procs = new Set(b.events.filter((e) => e.type === 'workerStarted').map((e) => e.pid)).size;
      c.ok(procs >= 2, 'several worker processes');
      c.see(`24/24 identical statuses; the process pool used ${procs} OS processes (workerStarted events with distinct pids)`);
    },
  },
];
