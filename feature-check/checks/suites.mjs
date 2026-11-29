import { P } from '../lib.mjs';

const area = 'Automated test suites';

export default [
  {
    id: 'K1', area, feature: 'Unit, conformance and CLI end-to-end tests, typecheck and the offline examples (`npm run verify`)',
    run(c) {
      const r = c.sh(P(), 'npm', ['run', 'verify'], { label: 'npm run verify' });
      c.eq(r.code, 0, 'exit code');
      const tests = /Tests\s+(\d+) passed \((\d+)\)/.exec(r.out.replace(/\x1b\[[0-9;]*m/g, ''));
      c.ok(tests, 'vitest summary');
      c.see(`${tests[1]}/${tests[2]} tests passed (unit, conformance incl. projects.feature, CLI end to end); typecheck clean; basic, orchestration (inline + process) and resilience examples green`);
    },
  },
  {
    id: 'K2', area, feature: 'Plugin test suites (Playwright, Selenium, axios)',
    run(c) {
      const counts = [];
      for (const p of ['playwright', 'selenium', 'axios']) {
        const r = c.sh(P('plugins', p), 'npm', ['test'], { label: `npm test   (plugins/${p})` });
        c.eq(r.code, 0, `${p}: exit code`);
        counts.push(`${p} ${/# pass (\d+)/.exec(r.out)?.[1]}`);
      }
      c.see(`node:test suites: ${counts.join(', ')}`);
    },
  },
];
