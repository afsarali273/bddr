#!/usr/bin/env node
/**
 * Feature check: runs every bddr feature through the real CLI against real projects (and real browsers and public
 * sites for the plugins) and writes a Markdown report.
 *
 *   node feature-check/run.mjs                      everything; report in docs/FEATURE-TEST-REPORT.md
 *   node feature-check/run.mjs --only D,F11         some areas or checks
 *   node feature-check/run.mjs --skip-browsers      no browser / plugin example runs
 *   node feature-check/run.mjs --skip-network       no public-site showcases
 *   node feature-check/run.mjs --report out.md
 *
 * Needs: `npm run build` at the root, `npm run build` in plugins/playwright and plugins/selenium, and `npm install`
 * in the examples that the live checks use (see feature-check/README.md).
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { cpus, totalmem, type as osType, release } from 'node:os';
import { Check, P } from './lib.mjs';
import { writeReport } from './report.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = opt('--only')?.split(',').map((s) => s.trim());
const skipBrowsers = args.includes('--skip-browsers');
const skipNetwork = args.includes('--skip-network');
const reportFile = opt('--report') ?? P('docs/FEATURE-TEST-REPORT.md');

const modules = ['specs', 'hooks', 'data', 'orchestration', 'dependencies', 'resilience', 'reporting', 'cli', 'projects', 'cross', 'cross2', 'edge', 'live', 'suites'];
const defs = [];
for (const m of modules) defs.push(...(await import(`./checks/${m}.mjs`)).default);

const wanted = (d) => !only || only.some((o) => d.id === o || d.id.replace(/\d+$/, '') === o);
const results = [];
const started = Date.now();
for (const def of defs.filter(wanted)) {
  const c = new Check(def);
  const t0 = Date.now();
  let status = 'passed';
  let error;
  try {
    if (def.needs === 'browsers' && skipBrowsers) c.skip('--skip-browsers');
    if (def.needs === 'network' && (skipNetwork || skipBrowsers)) c.skip(skipNetwork ? '--skip-network' : '--skip-browsers');
    await def.run(c);
  } catch (e) {
    status = e.skip ? 'skipped' : 'failed';
    error = e.message;
  }
  const ms = Date.now() - t0;
  results.push({ def, status, error, ms, commands: c.commands, evidence: c.evidence, scenarios: c.scenarios, steps: c.steps, runs: c.runs });
  const icon = status === 'passed' ? 'PASS' : status === 'failed' ? 'FAIL' : 'SKIP';
  process.stdout.write(`${icon}  ${def.id.padEnd(4)} ${def.feature}  (${(ms / 1000).toFixed(1)} s)\n`);
  if (error && status === 'failed') process.stdout.write(`      ${error.split('\n').join('\n      ')}\n`);
}

const sh = (cmd) => {
  try {
    return execSync(cmd, { cwd: P(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};
const env = {
  date: new Date().toISOString(),
  commit: process.env.FEATURE_CHECK_COMMIT ?? (sh('git rev-parse --short HEAD') || 'unknown'),
  node: process.version,
  os: `${osType()} ${release()} (${process.arch}), ${cpus().length} CPUs, ${Math.round(totalmem() / 2 ** 30)} GB`,
  browsers: process.env.FEATURE_CHECK_BROWSERS ?? '',
  durationMs: Date.now() - started,
  partial: !!(only || skipBrowsers || skipNetwork),
};
writeFileSync(reportFile, writeReport(results, env));
const failed = results.filter((r) => r.status === 'failed').length;
process.stdout.write(`\n${results.length} checks: ${results.length - failed - results.filter((r) => r.status === 'skipped').length} passed, ${failed} failed, ${results.filter((r) => r.status === 'skipped').length} skipped. Report: ${reportFile}\n`);
process.exit(failed ? 1 : 0);
