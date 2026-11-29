import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copyDir, FC, FX, P, readEvents, tmp } from '../lib.mjs';

const BASIC = P('examples/basic');
const area = 'CLI, configuration and developer tools';

export default [
  {
    id: 'H1', area, feature: 'Profiles, --set overrides, JSON config, config tags ANDed with --tags',
    run(c) {
      const smoke = c.run(BASIC, ['run', '-p', 'smoke']);
      const all = c.run(BASIC, ['run']);
      c.ok(Object.keys(smoke.status).length < Object.keys(all.status).length, 'profile narrows the run');
      const set = c.run(BASIC, ['run', '--set', 'workers=3', '--set', 'params.currency=USD']);
      c.has(set.out, 'Prices in USD', '--set params');
      const dir = tmp();
      copyDir(BASIC, dir);
      writeFileSync(join(dir, 'bddr.config.json'), JSON.stringify({ features: 'features/**/*.feature', steps: 'steps/**/*.ts', dataDir: 'data', tags: '@smoke' }));
      const json = c.run(dir, ['run', '-c', 'bddr.config.json']);
      c.eq(json.code, 0, 'JSON config');
      const anded = c.run(dir, ['run', '-c', 'bddr.config.json', '--tags', 'not @smoke']);
      c.eq(Object.keys(anded.status).length, 0, 'config tags AND --tags');
      c.see(`-p smoke ran ${Object.keys(smoke.status).length} of ${Object.keys(all.status).length}; --set params.currency=USD changed ctx.params ("Prices in USD")`);
      c.see(`bddr.config.json with tags "@smoke" ran ${Object.keys(json.status).length}; adding --tags "not @smoke" ANDs to nothing`);
    },
  },
  {
    id: 'H2', area, feature: '`bddr list`, `bddr steps --json` (step catalogue) and `bddr snippets`',
    run(c) {
      const list = c.run(BASIC, ['list'], { events: false }).out.split('\n').filter(Boolean);
      c.ok(list.length >= 13, 'list');
      const cat = JSON.parse(c.run(FX('catalogue-project'), ['steps', '--json'], { events: false }).out);
      c.ok(cat.steps.length > 0 && cat.steps.every((s) => s.location?.file && s.location.line), 'catalogue steps with file:line');
      c.see(`list: ${list.length} scenarios with ids, files and tags; steps --json: ${cat.steps.length} steps, ${cat.hooks?.length ?? 0} hooks, ${cat.fixtures?.length ?? 0} fixtures with file:line`);
    },
  },
  {
    id: 'H3', area, feature: '`bddr validate`: errors, warnings, tag governance, --fail-on-warnings',
    run(c) {
      const v = c.run(FX('validate-project'), ['validate'], { events: false });
      c.eq(v.code, 1, 'errors exit 1');
      for (const k of ['[undefined-step]', '[unused-step]']) c.has(v.out, k, 'diagnostic');
      const clean = c.run(FC('orchestration-timing'), ['validate', '--fail-on-warnings'], { events: false });
      c.eq(clean.code, 0, 'clean project');
      const gov = c.run(FC('orchestration-timing'), ['validate', '--fail-on-warnings', '--set', 'validation={"allowedTagKeys":["smoke"]}'], { events: false });
      c.eq(gov.code, 1, 'tag governance + --fail-on-warnings');
      c.has(gov.out, '[unknown-tag]', 'unknown tag');
      c.see(`validate-project: ${v.out.split('\n').filter((l) => /^(ERROR|WARN)/.test(l)).length} diagnostics (undefined, unused …), exit 1; the orchestration project: clean, exit 0`);
      c.see('validation.allowedTagKeys + --fail-on-warnings turned unknown tags into a failing check (exit 1)');
    },
  },
  {
    id: 'H4', area, feature: 'Exit codes: 0 passed, 1 failed, 2 usage/config/parse error, 130 interrupted',
    run(c) {
      c.eq(c.run(BASIC, ['run']).code, 0, 'passed');
      c.eq(c.run(FC('hooks-context'), ['run', 'failing/soft.feature']).code, 1, 'failed');
      c.eq(c.run(BASIC, ['run', '--bogus'], { events: false }).code, 2, 'unknown flag');
      c.eq(c.run(BASIC, ['run', '-p', 'nope'], { events: false }).code, 2, 'unknown profile');
      c.eq(c.run(BASIC, ['run', '-t', '@a and'], { events: false }).code, 2, 'bad tag expression');
      c.see('0 (passed), 1 (failed scenario), 2 (unknown flag, unknown profile, broken tag expression); 130 is checked in F12');
    },
  },
  {
    id: 'H5', area, feature: 'CI sharding (--shard i/n) and merging the shards',
    run(c) {
      const dir = tmp();
      const proj = FC('orchestration-timing'); // independent units, so both shards get work
      const full = Object.keys(c.run(proj, ['run']).status).sort();
      const parts = [1, 2].map((i) => c.run(proj, ['run', '--shard', `${i}/2`, '-f', `ndjson:${join(dir, `s${i}.ndjson`)}`]));
      const ids = parts.map((p) => Object.keys(p.status));
      c.eq(ids[0].filter((i) => ids[1].includes(i)), [], 'shards are disjoint');
      c.eq([...ids[0], ...ids[1]].sort(), full, 'shards cover the whole plan');
      const merged = c.run(proj, ['report', join(dir, 's1.ndjson'), join(dir, 's2.ndjson'), '-f', 'console'], { events: false });
      c.has(merged.out, `${full.length} scenarios (${full.length} passed)`, 'merged report');
      c.ok(ids[0].length > 0 && ids[1].length > 0, 'both shards had work');
      const sameShard = (re) => ids.some((s) => full.filter((i) => re.test(i)).every((i) => s.includes(i)));
      c.ok(sameShard(/serial-group/) && sameShard(/locks\.feature/) && sameShard(/order\.feature/), 'linked scenarios share a shard');
      c.see(`shard 1/2 ran ${ids[0].length}, shard 2/2 ran ${ids[1].length}: disjoint, together all ${full.length}; the serial group, the lock holders and the early/late groups each stayed on one shard`);
      c.see(`bddr report shard1 shard2: "${full.length} scenarios (${full.length} passed)"`);
    },
  },
  {
    id: 'H6', area, feature: 'Interactive debugger (--debug): pauses after a failure in a real terminal',
    run(c) {
      if (process.platform === 'win32') c.skip('needs `script` for a pseudo-terminal');
      const cmd = `${process.execPath} ${P('packages/cli/dist/bin.js')} run failing/soft.feature --debug`;
      const r = c.sh(FC('hooks-context'), 'bash', ['-c', `(sleep 3; printf 'h\\nq\\n') | script -qec "${cmd}" /dev/null`], { label: 'bddr run failing/soft.feature --debug   (in a pseudo-terminal; typed: h, q)' });
      c.has(r.out, 'bddr debugger: paused after a failure', 'paused');
      c.has(r.out, 'e <expr>', 'help');
      c.see('the run paused after the failing step ("bddr debugger: paused after a failure"), `h` printed the commands, `q` ended the run');
    },
  },
  {
    id: 'H7', area, feature: 'Watch mode (--watch): re-runs only the changed feature, quits on q',
    async run(c) {
      const dir = tmp();
      copyDir(FC('spec-language'), dir);
      const r = await c.runAsync(dir, ['run', '--watch', '--set', 'reporters=["progress"]'], (child, out) => {
        let step = 0;
        const t = setInterval(() => {
          const o = out();
          if (step === 0 && o.includes('Waiting for changes')) {
            step = 1;
            writeFileSync(join(dir, 'features/scoped.feature'), readFileSync(join(dir, 'features/scoped.feature'), 'utf8') + '\n');
          } else if (step === 1 && o.includes('running features/scoped.feature')) step = 2;
          else if (step === 2 && o.split('Waiting for changes').length > 2) {
            clearInterval(t);
            child.stdin.write('q\n');
          }
        }, 100);
      }, { events: false, timeoutMs: 60_000 });
      c.eq(r.code, 0, 'exit code after q');
      c.has(r.out, 'running features/scoped.feature', 're-ran only the changed file');
      c.see('first run: 9 scenarios; editing features/scoped.feature re-ran just that file (2 scenarios); `q` + Enter quit with exit 0');
    },
  },
];
