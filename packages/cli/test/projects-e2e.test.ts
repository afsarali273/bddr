/**
 * Projects through the real CLI (fixtures/projects-project): config projects with dependsOn, --project, --matrix,
 * -D precedence, --set projects.<name>, --rerun-failed on project ids, reports, and inline vs worker processes.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
const project = fileURLToPath(new URL('./fixtures/projects-project/', import.meta.url));
const built = existsSync(bin);

function bddr(...args: string[]) {
  const r = spawnSync(process.execPath, [bin, ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function runWithEvents(...args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'bddr-projects-'));
  const events = join(dir, 'events.ndjson');
  const junit = join(dir, 'junit.xml');
  const r = bddr(...args, '-f', `ndjson:${events}`, '-f', `junit:${junit}`);
  const status: Record<string, string> = {};
  const list = existsSync(events) ? readFileSync(events, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
  for (const e of list) if (e['type'] === 'scenarioFinished' && !e['willRetry']) status[e['scenarioId'] as string] = e['status'] as string;
  return { ...r, status, events, list, junit: existsSync(junit) ? readFileSync(junit, 'utf8') : '' };
}

const ALL = {
  'features/00-seed.feature::seed-data@seed': 'passed',
  'login@chromium': 'passed',
  'login@firefox': 'passed',
  'features/01-shop.feature::checkout@chromium': 'passed',
  'features/01-shop.feature::checkout@firefox': 'failed',
  'features/01-shop.feature::health@chromium': 'passed',
};

describe.skipIf(!built)('projects (CLI)', () => {
  it('runs every project: copies, per-project params, fixtures and exports; one failure stays in its project', () => {
    const r = runWithEvents();
    expect(r.code).toBe(1);
    expect(r.status).toEqual(ALL);
    expect(r.out).toContain('Shop [firefox]');
    expect(r.out).toContain('checkout [firefox]');
    expect(r.err).toBe('');
    const plan = r.list.find((e) => e['type'] === 'planReady')!;
    expect(plan['projects']).toEqual(['seed', 'chromium', 'firefox']);
    const suites = [...r.junit.matchAll(/<testsuite name="([^"]+)"/g)].map((m) => m[1]);
    expect(suites).toEqual(['Seed [seed]', 'Shop [chromium]', 'Shop [firefox]']);
  });

  it('worker processes give the same results as the inline pool', () => {
    const r = runWithEvents('--pool', 'process');
    expect(r.status).toEqual(ALL);
    const lastChromium = r.list.findLastIndex((e) => e['type'] === 'scenarioFinished' && String(e['scenarioId']).endsWith('@chromium'));
    const firstFirefox = r.list.findIndex((e) => e['type'] === 'scenarioStarted' && String(e['scenarioId']).endsWith('@firefox'));
    expect(lastChromium).toBeGreaterThan(-1);
    expect(firstFirefox).toBeGreaterThan(lastChromium);
  });

  it('accepts a parallel project override and rejects invalid modes', () => {
    const serial = bddr('plan', '--plan-format', 'json');
    expect(JSON.parse(serial.out)).toMatchObject({ projectMode: 'serial', projectOrder: ['seed', 'chromium', 'firefox'] });
    const parallel = bddr('plan', '--set', 'projectMode=parallel', '--shard', '1/2', '--plan-format', 'json');
    expect(JSON.parse(parallel.out)).toMatchObject({ projectMode: 'parallel' });
    expect(JSON.parse(parallel.out)).not.toHaveProperty('projectOrder');
    const invalid = bddr('run', '--set', 'projectMode=exclusive');
    expect(invalid.code).toBe(2);
    expect(invalid.err).toContain('projectMode must be serial or parallel');
  });

  it('--project selects projects and pulls in the ones they depend on (unless --no-deps); globs work', () => {
    expect(Object.keys(runWithEvents('--project', 'firefox').status).sort()).toEqual([
      'features/00-seed.feature::seed-data@seed',
      'features/01-shop.feature::checkout@firefox',
      'login@firefox',
    ]);
    expect(Object.keys(runWithEvents('--project', 'fire*', '--no-deps').status).sort()).toEqual(['features/01-shop.feature::checkout@firefox', 'login@firefox']);
    const bad = bddr('--project', 'webkit');
    expect(bad.code).toBe(2);
    expect(bad.err).toContain('--project webkit: no such project. Projects: seed, chromium, firefox');
  });

  it('-D wins over project params and warns; --set projects.<name>.x changes one project', () => {
    const fixed = runWithEvents('--project', 'firefox', '--set', 'projects.firefox.params.bug=fixed');
    expect(fixed.code).toBe(0);
    const d = runWithEvents('--project', 'firefox', '-D', 'browser=chromium');
    expect(d.err).toContain('-D browser=chromium overrides the "browser" param of project firefox');
    expect(d.status['features/01-shop.feature::checkout@firefox']).toBe('passed'); // now runs as chromium
  });

  it('--matrix replaces the config projects with projects built from params', () => {
    const r = runWithEvents('--matrix', 'browser=chromium,firefox', '--tags', '@ui');
    expect(r.status).toEqual({
      'login@chromium': 'passed',
      'login@firefox': 'passed',
      'features/01-shop.feature::checkout@chromium': 'passed',
      'features/01-shop.feature::checkout@firefox': 'failed',
    });
    expect(bddr('plan', '--matrix', 'browser=a,b', '--matrix', 'env=x,y').out).toContain('project b-y: ');
  });

  it('--rerun-failed reruns only the failed copy (and what it depends on)', () => {
    const first = runWithEvents();
    const again = runWithEvents('--rerun-failed', first.events, '--set', 'projects.firefox.params.bug=fixed');
    expect(again.status).toEqual({
      'features/00-seed.feature::seed-data@seed': 'passed',
      'login@firefox': 'passed',
      'features/01-shop.feature::checkout@firefox': 'passed',
    });
  });

  it('plan, list and validate know projects; a use key that names no plugin is reported', () => {
    const plan = bddr('plan');
    expect(plan.out).toContain('project firefox: 2 scenario(s), after seed, use fakeui, params region=sg browser=firefox');
    expect(bddr('plan', '--explain', 'login@firefox').out).toContain('project: firefox');
    expect(bddr('list', '--project', 'firefox', '--no-deps').out.split('\n').filter(Boolean).map((l) => l.split('\t')[0])).toEqual([
      'login@firefox',
      'features/01-shop.feature::checkout@firefox',
    ]);
    expect(bddr('validate').code).toBe(0);
    const typo = bddr('run', '--project', 'seed', '--set', 'projects.seed.use={"fakeiu":{}}');
    expect(typo.err).toContain('projects.seed.use.fakeiu: no plugin named "fakeiu" is loaded (plugins: fakeui)');
  });
});
