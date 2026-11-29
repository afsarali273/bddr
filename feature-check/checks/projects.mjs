import { FX, P } from '../lib.mjs';

const area = 'Projects (one run, several configurations)';
const PP = FX('projects-project');

export default [
  {
    id: 'I1', area, feature: 'Config projects: copies per project, project dependsOn, per-project params, fixtures and exports',
    run(c) {
      const r = c.run(PP, ['run']);
      c.eq(r.code, 1, 'exit code (one firefox-only failure on purpose)');
      c.eq(r.status, {
        'features/00-seed.feature::seed-data@seed': 'passed', 'login@chromium': 'passed', 'login@firefox': 'passed',
        'features/01-shop.feature::checkout@chromium': 'passed', 'features/01-shop.feature::checkout@firefox': 'failed',
        'features/01-shop.feature::health@chromium': 'passed',
      }, 'statuses');
      const seedEnd = r.events.find((e) => e.type === 'scenarioFinished' && e.scenarioId.endsWith('@seed')).ts;
      c.ok(r.events.filter((e) => e.type === 'scenarioStarted' && !e.scenarioId.endsWith('@seed')).every((e) => e.ts >= seedEnd), 'seed first');
      c.see('6 copies across seed/chromium/firefox; every copy waited for the seed project; checkout@firefox failed alone, chromium unaffected');
    },
  },
  {
    id: 'I2', area, feature: '--project (globs, dependency projects), --matrix, --set projects.<name>.x, -D precedence warning',
    run(c) {
      c.eq(Object.keys(c.run(PP, ['run', '--project', 'firefox']).status).length, 3, '--project firefox pulls in seed');
      c.eq(Object.keys(c.run(PP, ['run', '--project', 'fire*', '--no-deps']).status).length, 2, 'glob, --no-deps');
      c.eq(c.run(PP, ['run', '--project', 'firefox', '--set', 'projects.firefox.params.bug=fixed']).code, 0, '--set fixes firefox');
      const d = c.run(PP, ['run', '--project', 'firefox', '-D', 'browser=chromium']);
      c.has(d.err, 'overrides the "browser" param of project firefox', 'warning');
      const m = c.run(PP, ['run', '--matrix', 'browser=chromium,firefox', '--tags', '@ui']);
      c.eq(Object.keys(m.status).length, 4, '--matrix');
      c.see('--project firefox → 3 copies (seed pulled in); --project fire* --no-deps → 2; --set projects.firefox.params.bug=fixed → green');
      c.see('-D browser=chromium warned "overrides the browser param of project firefox"; --matrix browser=chromium,firefox → 4 copies');
    },
  },
  {
    id: 'I3', area, feature: 'Projects with worker processes and --rerun-failed of one copy',
    run(c) {
      const a = c.run(PP, ['run']);
      const b = c.run(PP, ['run', '--pool', 'process']);
      c.eq(b.status, a.status, 'same statuses');
      const again = c.run(PP, ['run', '--rerun-failed', a.file, '--set', 'projects.firefox.params.bug=fixed']);
      c.eq(Object.keys(again.status).sort(), ['features/00-seed.feature::seed-data@seed', 'features/01-shop.feature::checkout@firefox', 'login@firefox'], 'rerun');
      c.see('process pool: identical statuses; --rerun-failed reran only checkout@firefox (+ its login and the seed project)');
    },
  },
];
