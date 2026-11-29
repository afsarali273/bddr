import { afterEach, describe, expect, it } from 'vitest';
import { EventBus, buildPlan, parseSpec, type BddrEvent, type ProjectSpec } from '@bddr/core';
import { Executor, SupportRegistry, mergeDeep, projectOptions, resetGlobalRegistry, type StepContext } from '@bddr/runtime';

afterEach(() => void resetGlobalRegistry());

const SRC = `Feature: Shop
  @id:login @group:setup
  Scenario: log in
    Given I log in

  @dependsOn:login
  Scenario: buy
    Given I read the session
`;

async function run(r: SupportRegistry, projects: ProjectSpec[], params: Record<string, string> = {}, workers = 2) {
  const scenarios = parseSpec(SRC, 'shop.feature').scenarios;
  const plan = buildPlan(scenarios, scenarios, { projects, workers });
  expect(plan.errors).toEqual([]);
  const bus = new EventBus({ keepHistory: true });
  const result = await new Executor({ registry: r, bus, plan, params }).execute(scenarios);
  const of = <T extends BddrEvent['type']>(type: T) => bus.history!.filter((e): e is Extract<BddrEvent, { type: T }> => e.type === type);
  return { result, of };
}

describe('projects: executor', () => {
  it('params merge config < project; ctx.project carries name and use; ctx.scenario has project and baseId', async () => {
    const r = new SupportRegistry();
    const seen: string[] = [];
    r.defineStep('I log in', (ctx: StepContext) => {
      seen.push(`${ctx.scenario.id} ${ctx.scenario.baseId} ${ctx.project!.name} env=${ctx.params['env']} team=${ctx.params['team']} use=${JSON.stringify(ctx.project!.use)}`);
      ctx.export('session', `s-${ctx.project!.name}`);
    });
    r.defineStep('I read the session', (ctx: StepContext) => void seen.push(`${ctx.scenario.id} read ${ctx.from('login').get('session')}`));
    const { result } = await run(r, [{ name: 'eu', params: { env: 'eu' }, use: { playwright: { locale: 'de' } } }, { name: 'us', params: { env: 'us' } }], { team: 'qa', env: 'base' });
    expect(result.success).toBe(true);
    expect(seen.sort()).toEqual([
      'login@eu login eu env=eu team=qa use={"playwright":{"locale":"de"}}',
      'login@us login us env=us team=qa use={}',
      'shop.feature::buy@eu read s-eu', // ctx.from('login') reads the copy in its own project
      'shop.feature::buy@us read s-us',
    ]);
  });

  it('worker fixtures are created once per project; scenario fixtures see the project params', async () => {
    const r = new SupportRegistry();
    const made: string[] = [];
    const closed: string[] = [];
    r.defineFixture('browser', (ctx: { params: Readonly<Record<string, string>> }) => (made.push(ctx.params['browser']!), { name: ctx.params['browser'] }), {
      scope: 'worker',
      teardown: (b: { name: string }) => void closed.push(b.name),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.defineStep('I log in', ({ browser }: any) => void expect(['chromium', 'firefox']).toContain(browser.name));
    r.defineStep('I read the session', async (ctx: StepContext) => {
      const b = await ctx.fixture<{ name: string }>('browser');
      expect(b.name).toBe(ctx.params['browser']);
    });
    const { result } = await run(r, [{ name: 'ch', params: { browser: 'chromium' } }, { name: 'ff', params: { browser: 'firefox' } }]);
    expect(result.success).toBe(true);
    expect(made.sort()).toEqual(['chromium', 'firefox']);
    expect(closed.sort()).toEqual(['chromium', 'firefox']);
  });

  it('feature and group hooks run per project; group hooks match the plain name; ctx.groups uses it too', async () => {
    const r = new SupportRegistry();
    const trace: string[] = [];
    r.defineHook('feature', 'before', {}, (ctx) => void trace.push(`feature ${ctx.project?.name}`));
    r.defineHook('group', 'before', { tags: '@setup' }, (ctx) => {
      trace.push(`group ${(ctx as unknown as { groupName: string }).groupName} ${ctx.project?.name}`);
      (ctx as unknown as { group: { set(k: string, v: unknown): void } }).group.set('who', ctx.project?.name);
    });
    r.defineStep('I log in', (ctx: StepContext) => void trace.push(`groups.setup=${ctx.groups['setup']!.get('who')} in ${ctx.project!.name}`));
    r.defineStep('I read the session', () => {});
    const { result, of } = await run(r, [{ name: 'a' }, { name: 'b' }]);
    expect(result.success).toBe(true);
    expect(trace.filter((t) => t.startsWith('feature')).sort()).toEqual(['feature a', 'feature b']);
    expect(trace.filter((t) => t.startsWith('group ')).sort()).toEqual(['group setup a', 'group setup b']);
    expect(trace.filter((t) => t.startsWith('groups.')).sort()).toEqual(['groups.setup=a in a', 'groups.setup=b in b']);
    expect(of('featureStarted').map((e) => e.project).sort()).toEqual(['a', 'b']);
    expect(of('groupStarted').map((e) => `${e.group}|${e.project}`).sort()).toEqual(['setup@a|a', 'setup@b|b']);
    const planned = of('planReady')[0]!;
    expect(planned.projects).toEqual(['a', 'b']);
    expect(planned.scenarios.find((s) => s.id === 'shop.feature::buy@b')).toMatchObject({ project: 'b', baseId: 'shop.feature::buy' });
  });

  it('a failure in one project does not skip the other project\'s dependents', async () => {
    const r = new SupportRegistry();
    r.defineStep('I log in', (ctx: StepContext) => {
      if (ctx.project!.name === 'bad') throw new Error('no login here');
    });
    r.defineStep('I read the session', () => {});
    const { result } = await run(r, [{ name: 'bad' }, { name: 'good' }]);
    expect(Object.fromEntries(result.scenarioStatuses)).toEqual({
      'login@good': 'passed',
      'login@bad': 'failed',
      'shop.feature::buy@good': 'passed',
      'shop.feature::buy@bad': 'skipped',
    });
  });

  it.each(['serial', 'parallel'] as const)('keeps parallel groups concurrent with %s project scheduling', async (projectMode) => {
    const scenarios = parseSpec(`@group:checkout
Feature: Checkout
  Scenario: one
    Given I check out
  Scenario: two
    Given I check out
`, 'checkout.feature').scenarios;
    const plan = buildPlan(scenarios, scenarios, {
      projects: [{ name: 'chromium' }, { name: 'firefox' }], projectMode, workers: 2,
      groups: { checkout: { mode: 'parallel', workers: 2 } },
    });
    const registry = new SupportRegistry();
    const active = new Map<string, string>();
    const overlap: string[][] = [];
    registry.defineStep('I check out', async (ctx: StepContext) => {
      active.set(ctx.scenario.id, ctx.project!.name);
      if (active.size === 2) overlap.push([...active.values()]);
      await new Promise<void>((resolve) => setImmediate(resolve));
      active.delete(ctx.scenario.id);
    });
    const result = await new Executor({ registry, plan, bus: new EventBus() }).execute(scenarios);
    expect(result.success).toBe(true);
    if (projectMode === 'serial') expect(overlap).toEqual([['chromium', 'chromium'], ['firefox', 'firefox']]);
    else expect(overlap.some(([left, right]) => left !== right)).toBe(true);
  });

  it('settles group retries before moving to another project', async () => {
    const scenarios = parseSpec(`Feature: Checkout
  @id:checkout @group:checkout
  Scenario: buy
    Given I check out
`, 'checkout.feature').scenarios;
    const plan = buildPlan(scenarios, scenarios, {
      projects: [{ name: 'chromium' }, { name: 'firefox' }], workers: 2,
      groups: { checkout: { retry: 1 } },
    });
    const registry = new SupportRegistry();
    const attempts: string[] = [];
    registry.defineStep('I check out', (ctx: StepContext) => {
      const { id, attempt } = ctx.scenario;
      attempts.push(`${id}:${attempt}`);
      if (id === 'checkout@chromium' && attempt === 1) throw new Error('retry the group');
    });
    const result = await new Executor({ registry, plan, bus: new EventBus() }).execute(scenarios);
    expect(result.success).toBe(true);
    expect(attempts).toEqual(['checkout@chromium:1', 'checkout@chromium:2', 'checkout@firefox:1']);
  });
});

describe('projectOptions', () => {
  it('merges use.<plugin> deeply over the defaults; plain objects only', () => {
    const defaults = { browser: 'chromium', context: { locale: 'en', viewport: { width: 1, height: 2 } }, args: ['a'] };
    const ctx = { project: { name: 'x', use: { pw: { context: { viewport: { width: 9 } }, args: ['b'] } } } };
    expect(projectOptions(ctx, 'pw', defaults)).toEqual({ browser: 'chromium', context: { locale: 'en', viewport: { width: 9, height: 2 } }, args: ['b'] });
    expect(projectOptions(ctx, 'other', defaults)).toBe(defaults);
    expect(projectOptions(undefined, 'pw', defaults)).toBe(defaults);
    expect(mergeDeep({ a: 1 }, { a: undefined, b: 2 })).toEqual({ a: 1, b: 2 });
  });

  it('ctx.from() of an id that only exists in another project says to use <id>@<project>', async () => {
    const SRC2 = `Feature: Hint
  @id:seed @only-seed
  Scenario: seed
    Given I seed

  @id:reader
  Scenario: reader
    Given I read
`;
    const r = new SupportRegistry();
    let message = '';
    let full = '';
    r.defineStep('I seed', (ctx: StepContext) => ctx.export('v', 1));
    r.defineStep('I read', (ctx: StepContext) => {
      full = String(ctx.from('seed@seed').get('v'));
      try { ctx.from('seed'); } catch (e) { message = (e as Error).message; }
    });
    const scenarios = parseSpec(SRC2, 'hint.feature').scenarios;
    const plan = buildPlan(scenarios, scenarios, {
      projects: [{ name: 'seed', tags: '@only-seed' }, { name: 'a', tags: 'not @only-seed', dependsOn: ['seed'] }],
      workers: 1,
    });
    expect(plan.errors).toEqual([]);
    const result = await new Executor({ registry: r, bus: new EventBus({ keepHistory: true }), plan }).execute(scenarios);
    expect(result.success).toBe(true);
    expect(full).toBe('1');
    expect(message).toContain('no scenario with this id in the plan');
    expect(message).toContain('"seed@seed"');
  });
});
