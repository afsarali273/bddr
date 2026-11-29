import { FC, logs, readEvents } from '../lib.mjs';

const SPEC = FC('spec-language');
const area = 'Specs, selection and step definitions';

export default [
  {
    id: 'A1', area, feature: 'Gherkin: Background, Rule, data tables, doc strings, outlines with several Examples blocks',
    run(c) {
      const r = c.run(SPEC, ['run']);
      c.eq(r.code, 0, 'exit code');
      const plan = r.events.find((e) => e.type === 'planReady');
      const g = plan.scenarios.filter((s) => s.uri === 'features/gherkin.feature');
      c.eq(g.length, 5, 'gherkin.feature scenarios (3 + 2 outline rows)');
      c.ok(g.every((s) => s.steps[0].text === 'a cart with 2 items'), 'Background step runs first in every scenario');
      c.eq([...new Set(g.map((s) => s.ruleName))], ['Discounts', 'Data arguments'], 'rules');
      c.eq(g.filter((s) => s.example).map((s) => `${s.example.name}#${s.example.index}`), ['small#1', 'large#2'], 'outline rows from two Examples blocks');
      c.ok(g.some((s) => s.steps.some((st) => st.arg?.kind === 'dataTable')), 'data table argument');
      c.ok(g.some((s) => s.steps.some((st) => st.arg?.kind === 'docString' && st.arg.mediaType === 'json')), 'doc string with media type');
      c.eq(Object.values(r.status).filter((s) => s === 'passed').length, 9, 'all 9 scenarios of the project pass');
      c.see('5 scenarios from gherkin.feature: Background in each, 2 Rules, a data table, a JSON doc string, 1 outline expanded from 2 Examples blocks');
      c.see(`whole project: ${r.summary.scenarios.passed}/${r.summary.scenarios.total} scenarios, ${r.summary.steps.passed} steps passed`);
    },
  },
  {
    id: 'A2', area, feature: 'Localised Gherkin (# language: fr)',
    run(c) {
      const r = c.run(SPEC, ['run', 'features/french.feature']);
      c.eq(r.code, 0, 'exit code');
      c.eq(r.status, { 'features/french.feature::ajouter-un-article': 'passed' }, 'French scenario');
      c.see('Fonctionnalité / Scénario / Soit / Quand / Alors parsed; 3 French steps passed');
    },
  },
  {
    id: 'A3', area, feature: 'Markdown specs (.feature.md)',
    run(c) {
      const r = c.run(SPEC, ['run', 'features/guide.feature.md']);
      c.eq(r.code, 0, 'exit code');
      c.eq(r.status, { 'features/guide.feature.md::markdown-cart': 'passed' }, 'Markdown scenario');
      c.see('a Markdown document with prose and `* Given/When/Then` bullets ran as one scenario (3 steps passed)');
    },
  },
  {
    id: 'A4', area, feature: 'Stable scenario ids (@id, file::slug, outline rows) and key/value tags (ctx.scenario.meta)',
    run(c) {
      const r = c.run(SPEC, ['list'], { events: false });
      const ids = r.out.split('\n').filter(Boolean).map((l) => l.split('\t')[0]);
      for (const id of ['rule-discount', 'outline[1]', 'outline[2]', 'features/scoped.feature::vat-in-europe', 'features/french.feature::ajouter-un-article']) {
        c.ok(ids.includes(id), `id ${id} listed`);
      }
      c.has(r.out, '@owner:ann', 'key/value tag listed');
      c.see(`bddr list: ${ids.length} ids, e.g. rule-discount (from @id), outline[1]/outline[2] (rows), features/scoped.feature::vat-in-europe (slug)`);
      c.see('the scenario asserting ctx.scenario.meta.owner === "ann" passed in A1');
    },
  },
  {
    id: 'A5', area, feature: 'Selection: tag expressions, --name regex, file:line, folders and globs',
    run(c) {
      const count = (args) => Object.keys(c.run(SPEC, ['run', ...args]).status).length;
      c.eq(count(['--tags', '@smoke or @eu']), 2, '--tags "@smoke or @eu"');
      c.eq(count(['--tags', 'not @eu and not @us']), 7, '--tags "not @eu and not @us"');
      c.eq(count(['--name', 'VAT in']), 1, '--name regex');
      c.eq(count(['features/scoped.feature:9']), 1, 'file:line');
      c.eq(count(['features/gherkin.feature:16:23']), 2, 'file:line:line');
      c.eq(count(['features']), 9, 'folder');
      c.eq(count(['features/*.feature.md']), 1, 'glob');
      c.see('@smoke or @eu = 2, not @eu and not @us = 7, --name = 1, file:line = 1, file:line:line = 2, folder = 9, glob = 1');
    },
  },
  {
    id: 'A6', area, feature: 'Cucumber expressions, regular expressions and custom parameter types',
    run(c) {
      const r = c.run(SPEC, ['run', 'features/gherkin.feature']);
      c.eq(r.code, 0, 'exit code');
      const steps = r.events.filter((e) => e.type === 'stepFinished');
      c.ok(steps.some((s) => s.definition?.pattern === 'the total is {money}' && s.status === 'passed'), '{money} parameter type');
      c.ok(steps.some((s) => String(s.definition?.pattern).startsWith('/^I add') && s.status === 'passed'), 'regex step');
      c.see('"the total is 18.00 EUR" matched {money} (transformer -> { amount: 18, currency: "EUR" }); /^I add (\\d+) items$/ matched as a regex');
    },
  },
  {
    id: 'A7', area, feature: 'Scoped steps (same text, chosen by tags) - no ambiguity',
    run(c) {
      const r = c.run(SPEC, ['run', 'features/scoped.feature']);
      c.eq(r.code, 0, 'exit code');
      c.eq(Object.values(r.status), ['passed', 'passed'], 'both regions pass');
      c.see('"the VAT rate is {int}%" has a @eu and a @us definition; each scenario used its own (20% / 7%)');
    },
  },
  {
    id: 'A8', area, feature: 'Ambiguity detection',
    run(c) {
      const r = c.run(SPEC, ['run', 'negative/ambiguous.feature']);
      c.eq(r.code, 1, 'exit code');
      c.eq(Object.values(r.status), ['ambiguous'], 'status');
      const step = r.events.find((e) => e.type === 'stepFinished');
      c.eq(step.candidates?.length, 2, 'both candidates listed');
      c.see(`status ambiguous, exit 1, candidates: ${step.candidates.join(' | ')}`);
    },
  },
  {
    id: 'A9', area, feature: 'Undefined steps: strict mode, --no-strict, --dry-run and `bddr snippets`',
    run(c) {
      const strict = c.run(SPEC, ['run', 'negative/undefined.feature']);
      c.eq(strict.code, 1, 'strict exit code');
      c.eq(Object.values(strict.status), ['undefined'], 'status');
      c.eq(c.run(SPEC, ['run', 'negative/undefined.feature', '--no-strict']).code, 0, '--no-strict exit code');
      const dry = c.run(SPEC, ['run', 'negative', '--dry-run']);
      c.eq(Object.values(dry.status).sort(), ['ambiguous', 'undefined'], '--dry-run finds both problems');
      const snip = c.run(SPEC, ['snippets', 'negative/undefined.feature'], { events: false });
      c.has(snip.out, "Given('a step nobody wrote with {int} apples'", 'snippet');
      c.see('strict: exit 1; --no-strict: exit 0; --dry-run reported ambiguous + undefined without running steps');
      c.see("bddr snippets printed: Given('a step nobody wrote with {int} apples', ...)");
    },
  },
];
