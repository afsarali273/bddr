import { describe, expect, it } from 'vitest';
import { buildPlan, isValidProjectName, parseSpec, planToJSON, projectScenarioId, renderPlanText, shardPlan, splitProjectId, type ProjectSpec } from '@bddr/core';

const SHOP = `Feature: Shop
  @id:login @group:setup @smoke
  Scenario: log in
    Given ok

  @id:order @dependsOn:login @lock:db
  Scenario: create order
    Given ok

  @id:rows
  Scenario Outline: row <n>
    Given ok
    Examples:
      | n |
      | 1 |
      | 2 |
`;
const OTHER = `Feature: Other
  @id:other
  Scenario: other
    Given ok
`;
const all = () => [...parseSpec(SHOP, 'shop.feature').scenarios, ...parseSpec(OTHER, 'other.feature').scenarios];
const plan = (projects: ProjectSpec[], selected = all(), extra = {}) => buildPlan(all(), selected, { projects, groups: { setup: { mode: 'serial' } }, ...extra });

describe('projects: plan', () => {
  it('copies every selected scenario per project with id <id>@<project>, interleaved in base order', () => {
    const p = plan([{ name: 'chromium' }, { name: 'firefox' }]);
    expect(p.errors).toEqual([]);
    expect(p.nodes.map((n) => n.id)).toEqual([
      'login@chromium', 'login@firefox', 'order@chromium', 'order@firefox',
      'rows[1]@chromium', 'rows[1]@firefox', 'rows[2]@chromium', 'rows[2]@firefox',
      'other@chromium', 'other@firefox',
    ]);
    const n = p.byId.get('order@firefox')!;
    expect(n.project).toBe('firefox');
    expect(n.scenario).toMatchObject({ id: 'order@firefox', baseId: 'order', project: 'firefox', uri: 'shop.feature' });
    expect(p.projects!.map((x) => x.name)).toEqual(['chromium', 'firefox']);
  });

  it('resolves dependencies inside the project; locks stay global', () => {
    const p = plan([{ name: 'a' }, { name: 'b' }]);
    expect(p.byId.get('order@a')!.deps.map((d) => d.target)).toEqual(['login@a']);
    expect(p.byId.get('order@b')!.deps.map((d) => d.target)).toEqual(['login@b']);
    expect(p.byId.get('order@a')!.locks).toEqual(['db']);
    expect(p.byId.get('order@b')!.locks).toEqual(['db']);
  });

  it('groups are per project and keep their base name', () => {
    const p = plan([{ name: 'a' }, { name: 'b' }]);
    expect([...p.groups.keys()].sort()).toEqual(['setup@a', 'setup@b']);
    expect(p.groups.get('setup@b')).toMatchObject({ baseName: 'setup', project: 'b', mode: 'serial', members: ['login@b'] });
    expect(p.byId.get('login@a')!.groups).toEqual(['setup@a']);
  });

  it('tags and uris select per project; dependencies are still pulled in', () => {
    const p = plan([{ name: 'smoke', tags: '@smoke' }, { name: 'orders', tags: '@id:order' }, { name: 'other', uris: ['other.feature'] }]);
    expect(p.errors).toEqual([]);
    expect(p.nodes.filter((n) => n.project === 'smoke').map((n) => n.id)).toEqual(['login@smoke']);
    expect(p.nodes.filter((n) => n.project === 'orders').map((n) => [n.id, n.pulledInBy])).toEqual([
      ['login@orders', ['order@orders']],
      ['order@orders', undefined],
    ]);
    expect(p.nodes.filter((n) => n.project === 'other').map((n) => n.id)).toEqual(['other@other']);
  });

  it('a project without selected scenarios is left out', () => {
    const p = plan([{ name: 'a' }, { name: 'none', tags: '@nothing' }]);
    expect(p.projects!.map((x) => x.name)).toEqual(['a']);
  });

  it('project dependsOn: every node waits (hard) for every node of the other project, which is pulled in whole', () => {
    const p = plan([{ name: 'setup', uris: ['other.feature'] }, { name: 'app', tags: '@smoke', dependsOn: ['setup'] }], all().filter((s) => s.id === 'login'));
    expect(p.errors).toEqual([]);
    expect(p.nodes.map((n) => n.id)).toEqual(['other@setup', 'login@app']);
    expect(p.byId.get('login@app')!.deps).toEqual([{ target: 'other@setup', soft: false, via: 'project:setup' }]);
    expect(p.byId.get('other@setup')!.pulledInBy).toEqual(['project:app']);
    expect(renderPlanText(p)).toContain('<- project setup (1 scenario(s))');
  });

  it('without withDeps a dependency project is not pulled in (and its edges are absent)', () => {
    const p = plan([{ name: 'setup', uris: ['other.feature'] }, { name: 'app', tags: '@smoke', dependsOn: ['setup'] }], all().filter((s) => s.id === 'login'), { withDeps: false });
    expect(p.nodes.map((n) => n.id)).toEqual(['login@app']);
    expect(p.byId.get('login@app')!.deps).toEqual([]);
  });

  it('a scenario selected with `project` runs only in that project (reruns, shards)', () => {
    const login = all().find((s) => s.id === 'login')!;
    const p = plan([{ name: 'a' }, { name: 'b' }], [{ ...login, project: 'b' }]);
    expect(p.nodes.map((n) => n.id)).toEqual(['login@b']);
    const again = buildPlan(all(), p.nodes.map((n) => n.scenario), { projects: [{ name: 'a' }, { name: 'b' }] });
    expect(again.nodes.map((n) => n.id)).toEqual(['login@b']);
  });

  it('params and use are kept on the plan for the executor', () => {
    const p = plan([{ name: 'ff', params: { browser: 'firefox' }, use: { playwright: { browser: 'firefox' } } }]);
    expect(p.projects).toEqual([{ name: 'ff', params: { browser: 'firefox' }, use: { playwright: { browser: 'firefox' } }, dependsOn: [] }]);
    expect(planToJSON(p).nodes[0]).toMatchObject({ id: 'login@ff', project: 'ff' });
  });

  it('reports config errors: names, duplicates, unknown and cyclic dependsOn, bad tags', () => {
    const msgs = (ps: ProjectSpec[]) => plan(ps).errors.map((e) => e.message);
    expect(msgs([{ name: '42' }])[0]).toMatch(/invalid name "42"/);
    expect(msgs([{ name: 'a b' }])[0]).toMatch(/invalid name/);
    expect(msgs([{ name: 'a' }, { name: 'a' }])).toEqual(['projects: duplicate name "a"']);
    expect(msgs([{ name: 'a', dependsOn: ['zz'] }])).toEqual(['projects.a.dependsOn: unknown project "zz"']);
    expect(msgs([{ name: 'a', dependsOn: ['a'] }])).toEqual(['projects.a.dependsOn: a project cannot depend on itself']);
    expect(msgs([{ name: 'a', dependsOn: ['b'] }, { name: 'b', dependsOn: ['a'] }])[0]).toMatch(/dependency cycle a -> b -> a/);
    expect(msgs([{ name: 'a', tags: '@x and' }])[0]).toMatch(/^projects\.a\.tags: /);
  });

  it('a plan error found in only some projects names them; one found everywhere is reported once', () => {
    const bad = parseSpec('Feature: B\n  @dependsOn:missing @x\n  Scenario: b\n    Given ok\n', 'b.feature').scenarios;
    const everywhere = buildPlan(bad, bad, { projects: [{ name: 'a' }, { name: 'c' }] });
    expect(everywhere.errors.map((e) => e.message)).toEqual(['@dependsOn:missing: no scenario has this id (use @id:<name> on the target)']);
    const both = [...bad, ...parseSpec('Feature: G\n  Scenario: g\n    Given ok\n', 'g.feature').scenarios];
    const some = buildPlan(both, both, { projects: [{ name: 'a', tags: '@x' }, { name: 'c', tags: 'not @x' }] });
    expect(some.errors.map((e) => e.message)).toEqual(['@dependsOn:missing: no scenario has this id (use @id:<name> on the target) (project a)']);
  });

  it('sharding keeps project dependencies together and splits independent copies', () => {
    const p = plan([{ name: 'a' }, { name: 'b' }], all().filter((s) => s.id === 'other'));
    const s1 = shardPlan(p, { index: 1, count: 2 });
    const s2 = shardPlan(p, { index: 2, count: 2 });
    expect([...s1.ids, ...s2.ids].sort()).toEqual(['other@a', 'other@b']);
    expect(s1.ids.length).toBe(1);
  });

  it('ids helpers', () => {
    expect(projectScenarioId('rows[1]', 'ff')).toBe('rows[1]@ff');
    expect(splitProjectId('rows[1]@ff', ['ff', 'ch'])).toEqual({ baseId: 'rows[1]', project: 'ff' });
    expect(splitProjectId('a.feature::x@12', ['ff'])).toEqual({ baseId: 'a.feature::x@12' });
    expect(isValidProjectName('chromium-staging')).toBe(true);
    expect(isValidProjectName('12')).toBe(false);
    expect(isValidProjectName('-x')).toBe(false);
  });

  it('without projects nothing changes', () => {
    const p = buildPlan(all(), all(), { projects: [] });
    expect(p.projects).toBeUndefined();
    expect(p.nodes.map((n) => n.id)).toContain('login');
  });

  it('plans serial project batches by default, bringing prerequisites forward', () => {
    const configs = [{ name: 'app', dependsOn: ['seed'] }, { name: 'other' }, { name: 'seed' }];
    const p = plan(configs);
    expect(p.projects!.map((p) => p.name)).toEqual(['app', 'other', 'seed']);
    expect(planToJSON(p)).toMatchObject({ projectMode: 'serial', projectOrder: ['seed', 'app', 'other'] });
    expect(p.byId.get('login@other')!.deps).toEqual([]);
    expect(renderPlanText(p)).toContain('project mode: serial (seed -> app -> other)');
    const concurrent = plan(configs, all(), { projectMode: 'parallel' });
    expect(concurrent.projectMode).toBe('parallel');
    expect(concurrent.projectOrder).toBeUndefined();
  });
});
