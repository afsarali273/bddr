#!/usr/bin/env node
// Runs the suite as N shards one after another (what N CI machines would do), then merges the results.
//   node scripts/run-shards.mjs [N]        default 3
// The exit code is the worst shard's exit code, so a failing shard still fails the pipeline.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(here, '..', '..', 'packages', 'cli', 'dist', 'bin.js');
const count = Number(process.argv[2] ?? 3);
const reports = join(here, 'reports');
for (const f of (existsSync(reports) ? readdirSync(reports, { withFileTypes: true }) : []).filter((e) => e.name !== 'history')) rmSync(join(reports, f.name), { recursive: true, force: true });
mkdirSync(reports, { recursive: true });

const bddr = (...args) => spawnSync(process.execPath, [bin, '--config', join(here, 'bddr.config.ts'), ...args], { cwd: here, stdio: 'inherit' }).status ?? 1;

let worst = 0;
for (let i = 1; i <= count; i++) {
  console.log(`\n=== shard ${i}/${count} ===`);
  worst = Math.max(worst, bddr('run', '--shard', `${i}/${count}`, '--pool', 'process', '-f', `ndjson:reports/events-${i}.ndjson`));
}
const files = readdirSync(reports).filter((f) => /^events-\d+\.ndjson$/.test(f)).map((f) => `reports/${f}`);
console.log(`\n=== merge ${files.length} shard files ===`);
bddr('report', ...files, '-f', 'html:reports/report.html', '-f', 'junit:reports/junit.xml', '--save-history'); // records durations for the next run
process.exit(worst);
