/**
 * Feature check harness: runs the real `bddr` CLI against real projects and checks what actually happened
 * (exit codes, statuses, event timestamps, report files). No mocks.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = join(ROOT, 'packages/cli/dist/bin.js');
export const P = (...p) => join(ROOT, ...p); // repo path
export const FC = (...p) => join(ROOT, 'feature-check/projects', ...p);
export const FX = (...p) => join(ROOT, 'packages/cli/test/fixtures', ...p);

/** Scratch folder inside the repo, so copied projects still resolve the repo's @bddr packages. */
export const tmp = (prefix = 'run-') => {
  const base = join(ROOT, 'feature-check/.work');
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, prefix));
};

/** Recursive copy via cp -R (fs.cpSync fails with EACCES on some mounted folders). */
export const copyDir = (from, to) => { const r = spawnSync('cp', ['-R', `${from}/.`, to]); if (r.status !== 0) throw new Error(`cp failed: ${r.stderr}`); };

/** A throw-away project: `files` maps relative paths to text; `config` is the body of defineConfig({...}). */
export function miniProject(files, config = '', prefix = 'mini-') {
  const dir = tmp(prefix);
  const all = {
    'bddr.config.mjs': `import { defineConfig } from '@bddr/cli';\nexport default defineConfig({ features: 'features/**/*.feature', steps: 'steps/**/*.mjs', reporters: [['console', { colors: false }]], ${config} });\n`,
    'steps/s.mjs': STEPS,
    ...files,
  };
  for (const [rel, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}
const STEPS = `import { Given, Then } from '@bddr/runtime';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
Given('ok', () => {});
Given('it takes {int} ms', (_c, ms) => sleep(ms));
Given('it fails', () => { throw new Error('boom'); });
Then('the first attempt fails', (ctx) => { if (ctx.scenario.attempt === 1) throw new Error('transient'); });
`;

export function readEvents(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** Final status per scenario id (last non-retry scenarioFinished). */
export function statuses(events) {
  const out = {};
  for (const e of events) if (e.type === 'scenarioFinished' && !e.willRetry) out[e.scenarioId] = e.status;
  return out;
}
export const finished = (events) => events.filter((e) => e.type === 'scenarioFinished' && !e.willRetry);
export const summaryOf = (events) => events.find((e) => e.type === 'runFinished')?.summary;
export const logs = (events) => events.filter((e) => e.type === 'log').map((e) => e.message);

/** [start, end] of each scenario: first attempt start to final finish (ms timestamps from the events). */
export function intervals(events) {
  const map = {};
  for (const e of events) {
    if (e.type === 'scenarioStarted' && !map[e.scenarioId]) map[e.scenarioId] = { id: e.scenarioId, start: e.ts, worker: e.workerId };
    if (e.type === 'scenarioFinished' && !e.willRetry && map[e.scenarioId]) map[e.scenarioId].end = e.ts;
  }
  return Object.values(map).filter((i) => i.end !== undefined);
}
export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
export function anyOverlap(list) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (overlaps(list[i], list[j])) return [list[i].id, list[j].id];
  return undefined;
}
/** Highest number of scenarios running at the same moment. */
export function peak(list) {
  const pts = list.flatMap((i) => [[i.start, 1], [i.end, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let max = 0;
  for (const [, d] of pts) max = Math.max(max, (cur += d));
  return max;
}

class CheckFailure extends Error {}

/** Objects with sorted keys, so comparisons ignore key order (arrays keep their order). */
function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
  return v;
}

/** One check's context: run commands, assert, record evidence. */
export class Check {
  constructor(def) {
    this.def = def;
    this.commands = [];
    this.evidence = [];
    this.scenarios = 0;
    this.steps = 0;
    this.runs = 0;
  }

  /** Synchronous CLI run. `events: true` adds an NDJSON reporter and parses it. */
  run(cwd, args, opts = {}) {
    const file = join(tmp(), 'events.ndjson');
    const full = [...args, ...(opts.events === false ? [] : ['-f', `ndjson:${file}`])];
    const bin = opts.bin ?? CLI;
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [bin, ...full], {
      cwd,
      encoding: 'utf8',
      timeout: opts.timeoutMs ?? 300_000,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', ...(opts.env ?? {}) },
      input: opts.input,
      maxBuffer: 64 * 1024 * 1024,
    });
    return this.#record(cwd, args, bin, r.status, r.stdout ?? '', r.stderr ?? '', Date.now() - t0, file, opts);
  }

  /** Asynchronous run, for Ctrl+C and watch mode. `drive(child)` writes input or sends signals. */
  async runAsync(cwd, args, drive, opts = {}) {
    const file = join(tmp(), 'events.ndjson');
    const full = [...args, ...(opts.events === false ? [] : ['-f', `ndjson:${file}`])];
    const t0 = Date.now();
    const child = spawn(process.execPath, [CLI, ...full], { cwd, env: { ...process.env, NO_COLOR: '1', ...(opts.env ?? {}) }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const code = await new Promise((res) => {
      const t = setTimeout(() => child.kill('SIGKILL'), opts.timeoutMs ?? 60_000);
      child.on('exit', (c, sig) => (clearTimeout(t), res(c ?? (sig === 'SIGINT' ? 130 : null))));
      drive(child, () => out, () => readEvents(file));
    });
    return this.#record(cwd, args, CLI, code, out, err, Date.now() - t0, file, opts);
  }

  #record(cwd, args, bin, code, out, err, ms, file, opts) {
    const events = readEvents(file);
    const sum = summaryOf(events);
    if (sum) {
      this.scenarios += sum.scenarios.total;
      this.steps += sum.steps.total;
    }
    this.runs++;
    const where = relative(ROOT, cwd) || '.';
    const shown = args.map((a) => (/[\s"'*{}()|&<>]/.test(a) ? `'${a}'` : a)).join(' ');
    this.commands.push({ cmd: `${opts.label ?? (bin === CLI ? 'bddr' : 'npx bddr')} ${shown}`.trim(), cwd: where, code, ms, summary: sum });
    return { code, out, err, events, ms, file, status: statuses(events), summary: sum };
  }

  /** Spawn any other command (npm, npx bddr inside an example with its own install). */
  sh(cwd, command, args, opts = {}) {
    const t0 = Date.now();
    const r = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: opts.timeoutMs ?? 600_000, env: { ...process.env, NO_COLOR: '1', ...(opts.env ?? {}) }, maxBuffer: 64 * 1024 * 1024 });
    this.runs++;
    this.commands.push({ cmd: `${opts.label ?? `${command} ${args.join(' ')}`}`, cwd: relative(ROOT, cwd) || '.', code: r.status, ms: Date.now() - t0 });
    return { code: r.status, out: r.stdout ?? '', err: r.stderr ?? '', ms: Date.now() - t0 };
  }

  /** Run `npx bddr` inside an example that has its own node_modules (its installed @bddr version). */
  npxBddr(cwd, args, opts = {}) {
    const bin = join(cwd, 'node_modules/@bddr/cli/dist/bin.js');
    if (!existsSync(bin)) throw new CheckFailure(`${relative(ROOT, cwd)} is not installed (run npm install there)`);
    return this.run(cwd, args, { ...opts, bin });
  }

  ok(cond, message) {
    if (!cond) throw new CheckFailure(message);
  }
  eq(actual, expected, message) {
    const a = JSON.stringify(canonical(actual));
    const e = JSON.stringify(canonical(expected));
    if (a !== e) throw new CheckFailure(`${message}\n    expected: ${e}\n    actual:   ${a}`);
  }
  has(text, part, message) {
    if (!String(text).includes(part)) throw new CheckFailure(`${message ?? 'missing text'}: "${part}"`);
  }
  /** A line for the report: what was observed. */
  see(line) {
    this.evidence.push(line);
  }
  skip(reason) {
    const e = new Error(reason);
    e.skip = true;
    throw e;
  }
}

export { CheckFailure };
