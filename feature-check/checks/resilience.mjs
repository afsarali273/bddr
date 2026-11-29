import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FC, FX, logs, P, tmp } from '../lib.mjs';

const RT = FC('resilience-time');
const area = 'Resilience: retries, flaky tests, quarantine, time budgets, cancellation';
const fin = (r, id) => r.events.filter((e) => e.type === 'scenarioFinished' && !e.willRetry && e.scenarioId.includes(id));

const cache = {};
const main = (c) => {
  if (!cache.main) {
    cache.main = c.run(RT, ['run']);
    c.eq(cache.main.code, 0, 'resilience project exit code');
  } else c.commands.push({ cmd: '(reuses the run above)', cwd: 'feature-check/projects/resilience-time', code: 0, ms: 0 });
  return cache.main;
};

export default [
  {
    id: 'F1', area, feature: 'Step @repeat:N with {{i}}/{{n}} placeholders, and @concurrency',
    run(c) {
      const r = main(c);
      const rep = r.events.filter((e) => e.type === 'stepAttemptFinished' && e.text?.startsWith('I record item'));
      c.eq(rep.map((e) => e.text), [1, 2, 3, 4, 5].map((i) => `I record item "row-${i} of 5"`), 'repetition texts');
      c.eq(fin(r, 'repeat-concurrently')[0].status, 'passed', 'concurrent repetitions');
      c.see('@repeat:5 ran "row-1 of 5" … "row-5 of 5"; @repeat:6 @concurrency:6 of a 100 ms step finished in well under 6 × 100 ms (asserted in the step)');
      const v = c.run(RT, ['validate'], { events: false });
      c.eq(v.code, 0, 'validate accepts {{i}} outside quotes');
      c.see('{{i}} outside quotes ("task number {{i}}" with {int}) runs and passes `bddr validate` (finding 1 below, fixed)');
    },
  },
  {
    id: 'F2', area, feature: 'Step @retry:N with @delay and @backoff',
    run(c) {
      const r = main(c);
      const gaps = logs(r.events).find((m) => m.startsWith('gaps between checks'));
      c.ok(gaps, 'gaps logged');
      const att = r.events.filter((e) => e.type === 'stepAttemptFinished' && e.text === 'the job is ready').map((e) => e.status);
      c.eq(att, ['failed', 'failed', 'passed'], 'attempts');
      c.see(`polling step: attempts ${att.join(' → ')}; ${gaps} (@delay:60ms @backoff:2 → 60 ms, then 120 ms)`);
    },
  },
  {
    id: 'F3', area, feature: 'Scenario-wide step defaults (@stepRetry:N)',
    run(c) {
      const r = main(c);
      c.eq(fin(r, 'scenario-wide-default')[0].status, 'passed', 'status');
      c.see('@stepRetry:3 on the scenario let an untagged step pass on its 3rd attempt');
    },
  },
  {
    id: 'F4', area, feature: 'Scenario retry (@retry:N) and flaky detection',
    run(c) {
      const r = main(c);
      const runs = fin(r, 'scenario-retry-recovers').map((e) => e.status);
      c.eq(runs, ['passed'], 'final');
      const all = r.events.filter((e) => e.type === 'scenarioFinished' && e.scenarioId.includes('scenario-retry-recovers'));
      c.eq(all.map((e) => `${e.attempt}:${e.status}${e.flaky ? ':flaky' : ''}`), ['1:failed', '2:passed:flaky'], 'attempts');
      c.ok(r.summary.flaky >= 1, 'summary counts flaky');
      c.see(`attempt 1 failed, attempt 2 passed and was marked flaky; run summary: ${r.summary.flaky} flaky, ${r.summary.retried} retried, exit 0`);
    },
  },
  {
    id: 'F5', area, feature: 'Group retry with retryMembers: failed',
    run(c) {
      const r = main(c);
      const retrying = r.events.filter((e) => e.type === 'groupRetrying');
      c.eq(retrying.map((e) => [e.group, e.attempt, e.scenarioIds]), [['flakygroup', 2, ['g-flaky']]], 'groupRetrying');
      c.eq([fin(r, 'g-stable').length, fin(r, 'g-flaky').length], [1, 2], 'runs per member');
      c.see('the group re-ran once (attempt 2) with only the failed member; the passing member ran once; the group then passed');
    },
  },
  {
    id: 'F6', area, feature: 'Retry only matching errors (retry.on) and a custom retry analyzer',
    run(c) {
      const r = c.run(RT, ['run', 'filter', '--set', 'retry={"scenario":2,"on":["/transient/"]}']);
      c.eq(r.code, 1, 'exit code');
      const tries = (id) => r.events.filter((e) => e.type === 'scenarioFinished' && e.scenarioId.includes(id)).length;
      c.eq([tries('transient-error-is-retried'), tries('permanent-error'), tries('analyzer-vetoes')], [2, 1, 1], 'attempts');
      c.see('"transient network blip" retried and passed (2 attempts); "permanent: …" not retried (1); "transient … NO-RETRY" vetoed by setRetryAnalyzer (1)');
    },
  },
  {
    id: 'F7', area, feature: '--fail-on-flaky',
    run(c) {
      c.eq(c.run(RT, ['run', 'flaky']).code, 0, 'without the flag');
      const r = c.run(RT, ['run', 'flaky', '--fail-on-flaky']);
      c.eq(r.code, 1, 'with the flag');
      c.has(r.out, '1 flaky scenario(s) and failOnFlaky is on', 'reason');
      c.see('the same flaky pass: exit 0 normally, exit 1 with --fail-on-flaky ("1 flaky scenario(s) and failOnFlaky is on")');
    },
  },
  {
    id: 'F8', area, feature: '@quarantine: runs and reports, never fails the build',
    run(c) {
      const dir = tmp();
      const r = c.run(RT, ['run', 'quarantine', '-f', `junit:${join(dir, 'junit.xml')}`]);
      c.eq(r.code, 0, 'exit code');
      const q = r.events.find((e) => e.type === 'scenarioFinished' && e.quarantined);
      c.eq([q.status, r.summary.quarantined], ['failed', 1], 'quarantined failure');
      c.has(readFileSync(join(dir, 'junit.xml'), 'utf8'), '<skipped message="quarantined: known bug"', 'JUnit');
      c.see('the quarantined scenario failed, was reported (JUnit <skipped message="quarantined: known bug">), and the run exited 0');
    },
  },
  {
    id: 'F9', area, feature: '--retry, --rerun-failed and merging runs with `bddr report`',
    run(c) {
      const dir = tmp();
      const proj = FX('rerun-project');
      const first = c.run(proj, ['run', '-f', `ndjson:${join(dir, 'run1.ndjson')}`]);
      c.eq(first.code, 1, 'first run fails');
      c.has(c.run(proj, ['run', '--retry', '2']).out, 'attempt 2 failed', '--retry re-ran the scenario');
      const second = c.run(proj, ['run', '--rerun-failed', join(dir, 'run1.ndjson'), '-D', 'backend=up', '-f', `ndjson:${join(dir, 'run2.ndjson')}`]);
      c.eq([second.code, Object.keys(second.status).length], [0, 2], 'rerun only what did not pass');
      const merged = c.run(proj, ['report', join(dir, 'run1.ndjson'), join(dir, 'run2.ndjson'), '-f', 'console'], { events: false });
      c.has(merged.out, '3 scenarios (3 passed) · 2 flaky', 'merged');
      c.see('run 1: 1 passed, 1 failed, 1 skipped; --retry 2 re-ran the failing one; --rerun-failed ran only the 2 that did not pass');
      c.see('bddr report run1 run2 → "3 scenarios (3 passed) · 2 flaky" (later runs win, earlier failures become flaky)');
    },
  },
  {
    id: 'F10', area, feature: 'A crashing worker process fails only its scenario; --worker-crash-retry',
    run(c) {
      const proj = FX('pool-project');
      const r = c.run(proj, ['run', '-D', 'crash=yes']);
      c.eq(r.code, 1, 'exit code');
      c.eq([r.summary.scenarios.passed, r.summary.scenarios.failed], [7, 1], 'only the crashing scenario failed');
      c.ok(/worker w\d \(pid \d+\) exited unexpectedly/.test(r.out), 'crash reported');
      const retry = c.run(proj, ['run', '--name', 'Crashes', '-D', 'crash=yes', '--worker-crash-retry', '1']);
      const attempts = retry.events.filter((e) => e.type === 'scenarioFinished').length;
      c.eq(attempts, 2, 'crash retried on a fresh process');
      c.see('process.exit(3) inside a step: that scenario failed ("worker … exited unexpectedly"), the other 7 passed, the lane respawned');
      c.see('--worker-crash-retry 1: the crashed scenario ran a second time on a fresh worker');
    },
  },
  {
    id: 'F11', area, feature: 'Time budgets: step timeout, scenario @timeout, scenarioTimeout, group timeout, run timeout',
    run(c) {
      const t = c.run(RT, ['run', 'timeouts', '--timeout', '200']);
      const msg = (r, id) => (r.events.find((e) => e.type === 'scenarioFinished' && e.scenarioId.includes(id))?.error?.message ?? '').split('\n')[0];
      c.has(msg(t, 'step-slower'), 'timed out after 200 ms', 'step timeout');
      c.has(msg(t, 'scenario-slower'), '(time budget 200 ms)', '@timeout');
      const cfg = c.run(RT, ['run', 'timeouts/t.feature:2', '--set', 'scenarioTimeout=100ms']);
      c.has(msg(cfg, 'step-slower'), 'time budget 100 ms', 'scenarioTimeout');
      const g = c.run(RT, ['run', 'group-timeout']);
      c.eq(Object.values(g.status), ['passed', 'failed'], 'group: first member passed');
      c.has(msg(g, 'second-member'), 'Group "budget" timed out after 300 ms', 'group timeout');
      const run = c.run(RT, ['run', 'run-timeout', '--run-timeout', '600ms', '-w', '1']);
      c.eq(Object.values(run.status), ['passed', 'failed', 'skipped'], 'run timeout');
      c.has(run.events.find((e) => e.type === 'runFinished').error.message, 'Run timed out after 600 ms', 'run error');
      c.see(`step (--timeout 200): "${msg(t, 'step-slower')}"`);
      c.see(`@timeout:200ms: "${msg(t, 'scenario-slower').slice(0, 95)}…"`);
      c.see(`scenarioTimeout=100ms (config): "${msg(cfg, 'step-slower').slice(0, 70)}…"`);
      c.see('group budget 300 ms for two 200 ms members: 1st passed, 2nd failed "Group "budget" timed out after 300 ms"');
      c.see('--run-timeout 600ms over three 400 ms scenarios: passed, failed (timed out), skipped (cancelled); runFinished.error "Run timed out after 600 ms"');
    },
  },
  {
    id: 'F12', area, feature: 'Ctrl+C: cancels running work, runs After hooks, writes reports, exit 130',
    async run(c) {
      // Signal once the long scenario is really running (its start event is in the NDJSON file), not after a fixed delay.
      const r = await c.runAsync(RT, ['run', 'cancel', '-w', '1'], (child, _out, events) => {
        const t = setInterval(() => {
          if (events().some((e) => e.type === 'scenarioStarted')) {
            clearInterval(t);
            setTimeout(() => child.kill('SIGINT'), 300);
          }
        }, 50);
        setTimeout(() => (clearInterval(t), child.kill('SIGINT')), 20_000);
      }, { timeoutMs: 30_000 });
      c.eq(r.code, 130, 'exit code');
      c.ok(logs(r.events).some((m) => m.startsWith('cleanup ran for a long scenario')), 'After hook ran');
      c.ok(r.events.some((e) => e.type === 'runFinished'), 'report written');
      c.eq(r.status['cancel/c.feature::never-starts'], 'skipped', 'queued work skipped');
      c.see(`SIGINT during a 5 s step: exit 130 after ${r.ms} ms, the After hook ran, the queued scenario was skipped, the NDJSON report ended with runFinished`);
    },
  },
  {
    id: 'F13', area, feature: 'The resilience example end to end (both pools)',
    run(c) {
      for (const pool of ['inline', 'process']) {
        const r = c.run(P('examples/resilience'), ['run', '--pool', pool]);
        c.eq(r.code, 0, `${pool}: exit code`);
        c.ok(/6 scenarios \(5 passed, 1 failed\) · 2 flaky, 2 retried, 1 quarantined/.test(r.out), `${pool}: summary`);
      }
      c.see('examples/resilience: "6 scenarios (5 passed, 1 failed) · 2 flaky, 2 retried, 1 quarantined", exit 0, in both pools');
    },
  },
];
