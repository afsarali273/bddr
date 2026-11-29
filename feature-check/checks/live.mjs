import { existsSync } from 'node:fs';
import { P } from '../lib.mjs';

const area = 'Plugins, live: real browsers and real HTTP';
const ex = (n) => P('examples', n);
const need = (c, dir) => {
  if (!existsSync(`${dir}/node_modules/@bddr/cli`)) c.skip(`${dir.split('/').pop()} is not installed (npm install there)`);
};
const perProject = (r) => {
  const out = {};
  for (const [id, st] of Object.entries(r.status)) {
    const p = id.includes('@') ? id.slice(id.lastIndexOf('@') + 1) : '-';
    out[p] = out[p] ?? { passed: 0, total: 0 };
    out[p].total++;
    if (st === 'passed') out[p].passed++;
  }
  return Object.entries(out).map(([p, v]) => `${p} ${v.passed}/${v.total}`).join(', ');
};

export default [
  {
    id: 'J1', area, needs: 'browsers', feature: '@bddr/axios: API scenarios against a local HTTP API (published 0.1.1 from npm)',
    run(c) {
      const d = ex('axios-offline');
      need(c, d);
      const r = c.npxBddr(d, ['run']);
      c.eq(r.code, 0, 'exit code');
      c.see(`${r.summary.scenarios.passed}/${r.summary.scenarios.total} scenarios: list, create/read/delete, 400 and 404 as data, token handling, a second client`);
    },
  },
  {
    id: 'J2', area, needs: 'browsers', feature: '@bddr/playwright: Chromium UI + API, page objects, one session per serial feature (npm 0.1.1)',
    run(c) {
      const d = ex('playwright-offline');
      need(c, d);
      for (const pool of ['inline', 'process']) {
        const r = c.npxBddr(d, ['run', '--pool', pool, '-w', '2']);
        c.eq(r.code, 0, `${pool}: exit code`);
        if (pool === 'inline') c.see(`inline: ${r.summary.scenarios.passed}/${r.summary.scenarios.total} scenarios, ${r.summary.steps.passed} steps in real Chromium`);
      }
      c.see('process pool (2 browser processes): same result');
    },
  },
  {
    id: 'J3', area, needs: 'browsers', feature: '@bddr/selenium: Chrome and Firefox through WebDriver (npm 0.1.1)',
    run(c) {
      const d = ex('selenium-offline');
      need(c, d);
      for (const b of ['chrome', 'firefox']) {
        const r = c.npxBddr(d, ['run', '-D', `browser=${b}`]);
        c.eq(r.code, 0, `${b}: exit code`);
        c.see(`${b}: ${r.summary.scenarios.passed}/${r.summary.scenarios.total} scenarios (login, @serial @reuseSession journey, a second session)`);
      }
    },
  },
  {
    id: 'J4', area, needs: 'browsers', feature: 'Playwright projects: Chromium, Firefox and a Pixel 7 in one run',
    run(c) {
      const d = ex('playwright-projects');
      need(c, d);
      const r = c.npxBddr(d, ['run']);
      c.eq(r.code, 0, 'exit code');
      c.eq(r.events.find((e) => e.type === 'planReady').projects, ['setup', 'api', 'chromium', 'firefox', 'mobile'], 'projects');
      c.see(`${r.summary.scenarios.passed}/${r.summary.scenarios.total} copies passed: ${perProject(r)}`);
      c.see('the layout scenario passed on all three browser projects with each project\'s viewport (1280 / 1280 / 412 px) and locale (en-GB / en-GB / de-DE)');
    },
  },
  {
    id: 'J5', area, needs: 'browsers', feature: 'Selenium projects: Chrome, Firefox and a narrow Chrome window in one run',
    run(c) {
      const d = ex('selenium-projects');
      need(c, d);
      const r = c.npxBddr(d, ['run']);
      c.eq(r.code, 0, 'exit code');
      c.see(`${r.summary.scenarios.passed}/${r.summary.scenarios.total} copies passed: ${perProject(r)}`);
    },
  },
  {
    id: 'J6', area, needs: 'network', feature: 'Playwright showcase against public sites (UI, API, mixed, data-driven, groups)',
    run(c) {
      const d = ex('playwright-showcase');
      need(c, d);
      const r = c.npxBddr(d, ['run'], { timeoutMs: 600_000 });
      c.eq(r.code, 0, 'exit code');
      c.see(`${r.summary.scenarios.passed}/${r.summary.scenarios.total} scenarios, ${r.summary.steps.passed} steps in ${(r.ms / 1000).toFixed(0)} s against The Internet, SauceDemo, TodoMVC, JSONPlaceholder, DummyJSON, playwright.dev and HTTPBin${r.summary.flaky ? ` (${r.summary.flaky} flaky, recovered by retry)` : ''}`);
    },
  },
  {
    id: 'J7', area, needs: 'network', feature: 'Selenium showcase against public sites',
    run(c) {
      const d = ex('selenium-showcase');
      need(c, d);
      const r = c.npxBddr(d, ['run'], { timeoutMs: 600_000 });
      c.eq(r.code, 0, 'exit code');
      c.see(`${r.summary.scenarios.passed}/${r.summary.scenarios.total} scenarios, ${r.summary.steps.passed} steps in ${(r.ms / 1000).toFixed(0)} s in Chrome against The Internet and SauceDemo${r.summary.flaky ? ` (${r.summary.flaky} flaky, recovered by retry)` : ''}`);
    },
  },
];
