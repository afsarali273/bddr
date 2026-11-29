import { FC, logs, P } from '../lib.mjs';

const HC = FC('hooks-context');
const area = 'Hooks, context, fixtures and logging';

export default [
  {
    id: 'B1', area, feature: 'Hook lifecycle at every level, in order (run, worker, group, feature, rule, scenario, step)',
    run(c) {
      const r = c.run(HC, ['run', '-w', '1']);
      c.eq(r.code, 0, 'exit code');
      const trace = logs(r.events).filter((m) => m.startsWith('trace ')).map((m) => m.slice(6));
      const expected = [
        'BeforeAll', 'BeforeWorker', 'BeforeGroup shop', 'BeforeFeature Lifecycle', 'BeforeRule Orders', 'Before Make an order',
        'BeforeStep the run, group and feature stores are visible', 'AfterStep the run, group and feature stores are visible',
        'BeforeStep I export the order id "A-1"', 'AfterStep I export the order id "A-1"',
        'BeforeStep the scenario store starts empty', 'AfterStep the scenario store starts empty',
        'BeforeStep the params are env "config" and region "sg"', 'AfterStep the params are env "config" and region "sg"',
        'After Make an order', 'AfterRule Orders', 'AfterFeature Lifecycle', 'AfterGroup shop', 'AfterWorker', 'AfterAll',
      ];
      c.eq(trace, expected, 'hook order');
      c.see(`${trace.length} hook calls in the documented order: ${expected.filter((t) => !t.includes('Step')).join(' → ')} (plus BeforeStep/AfterStep around each step)`);
    },
  },
  {
    id: 'B2', area, feature: 'Hooks in worker processes: run hooks once in the parent, worker hooks once per process',
    run(c) {
      const r = c.run(HC, ['run', '--pool', 'process', '-w', '2']);
      c.eq(r.code, 0, 'exit code');
      const trace = logs(r.events).filter((m) => m.startsWith('trace '));
      const n = (t) => trace.filter((m) => m === `trace ${t}`).length;
      c.eq(n('BeforeAll'), 1, 'BeforeAll once');
      c.eq(n('AfterAll'), 1, 'AfterAll once');
      const workers = new Set(r.events.filter((e) => e.type === 'scenarioStarted').map((e) => e.workerId)).size;
      c.eq(n('BeforeWorker'), workers, 'BeforeWorker per worker process');
      c.see(`BeforeAll/AfterAll once; ${workers} worker processes, ${n('BeforeWorker')} BeforeWorker and ${n('AfterWorker')} AfterWorker calls; 6/6 scenarios passed`);
    },
  },
  {
    id: 'B3', area, feature: 'Hook failure semantics: a failing BeforeFeature skips its scenarios, AfterFeature still runs',
    run(c) {
      const r = c.run(HC, ['run', 'failing/feature-hook.feature']);
      c.eq(r.code, 1, 'exit code');
      c.eq(Object.values(r.status), ['skipped', 'skipped'], 'both scenarios skipped');
      const reason = r.events.find((e) => e.type === 'scenarioFinished').reason;
      c.has(reason, 'BeforeFeature hook "seed the database" failed', 'skip reason');
      c.ok(logs(r.events).includes('trace AfterFeature BeforeFeature fails'), 'AfterFeature ran');
      c.see(`2 scenarios skipped with reason "${reason}"; AfterFeature still ran; exit 1`);
    },
  },
  {
    id: 'B4', area, feature: 'Scoped stores (run, group, feature, scenario), params and -D overrides',
    run(c) {
      const r = c.run(HC, ['run', '--name', 'Make an order']);
      c.eq(r.code, 0, 'exit code');
      const d = c.run(HC, ['run', '--name', 'Make an order', '-D', 'env=cli']);
      c.eq(d.code, 1, '-D changes the param, so the step expecting "config" fails');
      const err = d.events.find((e) => e.type === 'stepFinished' && e.error).error.message;
      c.has(err, "'cli' !== 'config'", '-D value reached ctx.params');
      c.see('ctx.run (set in BeforeAll), ctx.groups.shop (BeforeGroup) and ctx.feature (BeforeFeature) read in a step; ctx.state isolated per scenario');
      c.see(`config params env=config, region=sg; with -D env=cli the step saw env "cli" (assertion: ${err.split('\n')[0]})`);
    },
  },
  {
    id: 'B5', area, feature: 'Scenario-to-scenario data: ctx.export / ctx.from (inline and across worker processes)',
    run(c) {
      for (const pool of ['inline', 'process']) {
        const r = c.run(HC, ['run', '--name', 'order', '--pool', pool, '-w', '2']);
        c.eq(r.status, { 'make-order': 'passed', 'features/lifecycle.feature::read-the-order': 'passed' }, `${pool} pool`);
      }
      c.see('"Read the order" (@dependsOn:make-order) read orderId "A-1" exported by "Make an order", in the inline pool and between worker processes');
    },
  },
  {
    id: 'B6', area, feature: 'Fixtures (scenario, feature, worker scope) and class steps with dependency injection',
    run(c) {
      const r = c.run(HC, ['run', '--name', 'Fixtures', '-w', '1']);
      c.eq(r.code, 0, 'exit code');
      const lines = logs(r.events).filter((m) => m.startsWith('fixtures '));
      c.eq(lines, ['fixtures scenario=1 feature=1 worker=1', 'fixtures scenario=2 feature=1 worker=1'], 'fixture instances');
      c.see('scenario fixture: a new value per scenario (1, 2); feature and worker fixtures: one shared value (1)');
      c.see('@Steps class with static inject = [Counter]; Counter received the scenario context through CONTEXT');
    },
  },
  {
    id: 'B7', area, feature: 'Step options: retry and timeoutMs on a step definition',
    run(c) {
      const ok = c.run(HC, ['run', '--name', 'own retry']);
      c.eq(ok.code, 0, 'retry: exit code');
      const att = ok.events.filter((e) => e.type === 'stepAttemptFinished').map((e) => e.status);
      c.eq(att, ['failed', 'failed', 'passed'], 'attempts');
      const slow = c.run(HC, ['run', 'failing/step-timeout.feature']);
      c.eq(slow.code, 1, 'timeout: exit code');
      const msg = slow.events.find((e) => e.type === 'stepFinished').error.message;
      c.has(msg, 'timed out after 100 ms', 'timeout message');
      c.see(`{ retry: 3 }: attempts ${att.join(' → ')}; { timeoutMs: 100 } on a 500 ms step: "${msg}"`);
    },
  },
  {
    id: 'B8', area, feature: 'Soft assertions report every failure together',
    run(c) {
      const r = c.run(HC, ['run', 'failing/soft.feature']);
      c.eq(r.code, 1, 'exit code');
      const msg = r.events.find((e) => e.type === 'stepFinished').error.message;
      c.has(msg, '2 soft assertion(s) failed', 'count');
      c.has(msg, 'first soft failure', 'first');
      c.has(msg, 'second soft failure', 'second');
      c.see('one passing and two failing ctx.soft.check() calls: the step failed once, listing both failures');
    },
  },
  {
    id: 'B9', area, feature: 'Logging levels, --log-level, attachments and images',
    run(c) {
      const r = c.run(HC, ['run', '--name', 'Logs']);
      const levels = r.events.filter((e) => e.type === 'log' && e.scenarioId).map((e) => e.level);
      for (const l of ['debug', 'info', 'warn', 'error']) c.ok(levels.includes(l), `${l} log in the events`);
      const att = r.events.filter((e) => e.type === 'attachment').map((e) => e.mediaType);
      c.ok(att.includes('application/json'), 'json attachment');
      const img = r.events.find((e) => e.type === 'log' && e.attachment);
      c.eq(img?.attachment?.mediaType, 'image/png', 'ctx.log.image');
      c.ok(!r.out.includes('a debug line') && r.out.includes('an info line'), 'console default level is info');
      c.has(c.run(HC, ['run', '--name', 'Logs', '--log-level', 'debug']).out, 'a debug line', '--log-level debug');
      c.ok(!c.run(HC, ['run', '--name', 'Logs', '--log-level', 'warn']).out.includes('an info line'), '--log-level warn hides info');
      c.see(`events hold debug/info/warn/error logs, a JSON attachment and a PNG image; console shows info+ by default, debug with --log-level debug, warn+ with --log-level warn`);
    },
  },
];
