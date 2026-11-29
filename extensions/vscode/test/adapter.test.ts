import { describe, expect, it } from 'vitest';
import { NodeAdapter, owners, glueAt, type Catalogue } from '../src/adapter.js';
import { scenarioTags, stepTags, tagsFor } from '../src/tags.js';
import { STEP_TAG_KEYS } from '@bddr/core';

describe('editor run and navigation contract', () => {
  const runner = new NodeAdapter('/project with spaces/cli.js', '/project with spaces', '/project with spaces/ci.ts');
  const options = { profile: 'ci', project: 'pw-*', tags: '@smoke and not @wip', workers: '4' };

  it('preserves filters as single arguments and keeps suite parallelism', () => {
    const launch = runner.runCommand(options);
    expect(launch.args).toEqual([runner.entry, 'run', '--config', runner.config, '--profile', 'ci',
      '--project', 'pw-*', '--tags', '@smoke and not @wip', '--workers', '4']);
    expect(runner.debuggerConfig(options, 'features/pay.feature:9').args).toEqual([
      'run', '--config', runner.config, '--profile', 'ci', '--project', 'pw-*', '--tags', options.tags,
      '--debug', 'features/pay.feature:9',
    ]);
  });

  it('returns all glue candidates and owners of a shared step across rows', () => {
    const data: Catalogue = {
      schemaVersion: 1, language: 'typescript',
      steps: ['a', 'b'].map((id, n) => ({ id, kind: 'regex', pattern: '^pay$', location: { file: 'glue.ts', line: n + 1 } })),
      bindings: { errors: [], scenarios: [8, 9].map(line => ({
        id: String(line), name: 'pay', line, declarationLine: 3, tags: [],
        steps: [{ line: 4, text: 'pay', definitions: ['a', 'b'] }],
      })) },
    };
    expect(glueAt(data, 4).map(l => l.line)).toEqual([1, 2]);
    expect(glueAt(data, 3)).toEqual([]);
    const scenarios = data.bindings!.scenarios;
    expect(owners(scenarios, 4)).toEqual(scenarios);
    expect(owners(scenarios, 3)).toEqual(scenarios);
    expect(owners(scenarios, 9)).toEqual([scenarios[1]]);
  });

  it('offers the runtime inline keys and keeps retry scope distinct', () => {
    expect(Object.keys(stepTags).map(key => key.slice(1).split(':')[0]).sort()).toEqual([...STEP_TAG_KEYS].sort());
    expect(tagsFor('  When I pay @')).toBe(stepTags);
    expect(tagsFor('  @smoke @')).toBe(scenarioTags);
    expect(tagsFor('  # @')).toBeUndefined();
  });
});

describe('native port launch contract', () => {
  for (const language of ['java', 'python'] as const) {
    it('preserves ' + language + ' command prefixes, debugger settings and repeated projects', () => {
      const java = language === 'java';
      const prefix = java ? ['-cp', 'project classes', 'demo.Main'] : ['-m','demo.runner'];
      const settings = java ? {mainClass:'demo.Main',classPaths:['project classes']} : {module:'demo.runner',python:'python3'};
      const runner = new NodeAdapter(java ? 'java' : 'python3','/work',undefined,{language,debugLaunch:settings},prefix);
      const options = {projects:['sg','uk']};
      expect(runner.runCommand(options).args).toEqual([...prefix,'run','--project','sg','--project','uk']);
      expect(runner.debuggerConfig(options)).toMatchObject({...settings,type:java ? 'java':'debugpy',args:['run','--project','sg','--project','uk','--debug']});
    });
  }
});
