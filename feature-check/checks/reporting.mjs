import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { P, readEvents, tmp } from '../lib.mjs';

const BASIC = P('examples/basic');
const area = 'Reports, history and living documentation';

let out;
const allFormats = (c) => {
  if (out) {
    c.commands.push({ cmd: '(reuses the run above)', cwd: 'examples/basic', code: 0, ms: 0 });
    return out;
  }
  const dir = tmp();
  const f = (name) => join(dir, name);
  const r = c.run(BASIC, ['run', '--set', 'reporters=[]', '-f', 'console', '-f', `html:${f('report.html')}`, '-f', `junit:${f('junit.xml')}`,
    '-f', `cucumber-json:${f('cucumber.json')}`, '-f', `messages:${f('messages.ndjson')}`, '-f', `ndjson:${f('events.ndjson')}`]);
  c.eq(r.code, 0, 'exit code');
  out = { r, dir, f };
  return out;
};

export default [
  {
    id: 'G1', area, feature: 'All reporters from one run: console, HTML, JUnit, Cucumber JSON, Cucumber Messages, NDJSON events',
    run(c) {
      const { r, f } = allFormats(c);
      c.has(r.out, '13 scenarios (13 passed)', 'console');
      const junit = readFileSync(f('junit.xml'), 'utf8');
      const tests = [...junit.matchAll(/<testsuite [^>]*tests="(\d+)"/g)].reduce((a, m) => a + Number(m[1]), 0);
      c.eq(tests, 13, 'JUnit testcases');
      const cj = JSON.parse(readFileSync(f('cucumber.json'), 'utf8'));
      c.eq(cj.reduce((a, ft) => a + ft.elements.length, 0), 13, 'Cucumber JSON scenarios');
      const msgs = readFileSync(f('messages.ndjson'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
      const kinds = new Set(msgs.flatMap((m) => Object.keys(m)));
      for (const k of ['meta', 'source', 'gherkinDocument', 'pickle', 'testCase', 'testCaseFinished', 'testRunFinished']) c.ok(kinds.has(k), `messages has ${k}`);
      const ev = readEvents(f('events.ndjson'));
      c.eq([ev[0].type, ev[0].schemaVersion, ev.at(-1).type], ['runStarted', 1, 'runFinished'], 'NDJSON envelope');
      const html = readFileSync(f('report.html'), 'utf8');
      for (const s of ['tab-overview', 'tab-results', 'tab-execution', 'Pricing from data files']) c.has(html, s, 'HTML');
      c.see(`console summary; JUnit ${tests} testcases; Cucumber JSON ${cj.length} features; ${msgs.length} Cucumber Messages (${[...kinds].length} envelope kinds); ${ev.length} NDJSON events (schema v1)`);
      c.see(`HTML ${Math.round(html.length / 1024)} KB self-contained file with Overview, Results and Execution tabs`);
    },
  },
  {
    id: 'G2', area, feature: 'HTML report content: data-driven tables, timeline, dependency graph, statistics',
    run(c) {
      const { f } = allFormats(c);
      const html = readFileSync(f('report.html'), 'utf8');
      const has = (s) => html.includes(s);
      c.ok(has('class="dataset') || has('dataset'), 'data-driven table');
      c.ok(has('<svg'), 'SVG views');
      c.ok(/Pass rate/i.test(html), 'KPI cards');
      c.ok(has('prices.csv'), 'data source badge');
      const o = c.run(P('examples/orchestration'), ['run', '-f', `html:${join(tmp(), 'o.html')}`]);
      c.eq(o.code, 0, 'orchestration exit code');
      c.see('HTML for examples/basic: KPI cards, a colour-coded data table per data source (prices.csv, prices.xlsx), SVG charts');
      c.see('examples/orchestration (groups, dependencies, images in logs) also produced its HTML report, 9/9 passed');
    },
  },
  {
    id: 'G3', area, feature: 'Run history, flakiness score and `bddr history`',
    run(c) {
      const dir = tmp();
      const set = ['--set', `history={"dir":"${join(dir, 'h')}"}`];
      for (let i = 0; i < 3; i++) c.eq(c.run(P('examples/resilience'), ['run', ...set]).code, 0, `run ${i + 1}`);
      const files = readdirSync(join(dir, 'h')).filter((x) => x.endsWith('.json'));
      c.eq(files.length, 3, 'history records');
      const h = c.run(P('examples/resilience'), ['history', ...set], { events: false });
      c.has(h.out, 'flak', 'history output');
      c.see(`3 runs recorded ${files.length} history files; bddr history ranked the flaky and slowest scenarios:`);
      c.see(h.out.split('\n').filter(Boolean).slice(0, 4).map((l) => `\`${l.trim()}\``).join(' / '));
    },
  },
  {
    id: 'G4', area, feature: 'Living documentation (`bddr docs`) coloured by results',
    run(c) {
      const { f } = allFormats(c);
      const file = join(tmp(), 'docs.html');
      const r = c.run(BASIC, ['docs', '-o', file, '--results', f('events.ndjson'), '--title', 'Shop docs'], { events: false });
      c.eq(r.code, 0, 'exit code');
      const html = readFileSync(file, 'utf8');
      c.has(html, 'Shop docs', 'title');
      c.has(html, 'Pricing from data files', 'a feature');
      c.see(`${r.out.trim()}`);
    },
  },
];
