import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EventBus, buildPlan, createFileDataLoader, parseSpecAsync, selectScenarios, type BddrEvent, type PlanOptions, type Status } from '@bddr/core';
import { Executor, SupportRegistry } from '@bddr/runtime';
import { registerConformanceSteps } from './steps.js';

const dir = fileURLToPath(new URL('../features/', import.meta.url));
// @data files live in conformance/data (dataDir), spec URIs are relative to conformance/features.
const dataLoader = createFileDataLoader({ dataDir: fileURLToPath(new URL('../data/', import.meta.url)), rootDir: dir });

interface Expected {
  /** Plan options (workers, groups). Default: workers 1, groups from tags only. */
  config?: PlanOptions;
  scenarios?: Record<string, Status>;
  steps?: Record<string, Status[]>;
  trace?: string[];
  /** The same strings as the trace, in any order (for parallel runs). */
  traceUnordered?: string[];
  success?: boolean;
  /** Executor options: default step/scenario time budgets, run-level retry policy, strict mode, fail-fast, run params. */
  executor?: {
    stepTimeoutMs?: number;
    scenarioTimeoutMs?: number;
    retry?: { scenario?: number; on?: string[]; failOnFlaky?: boolean };
    strict?: boolean;
    failFast?: boolean;
    params?: Record<string, string>;
  };
  /** Tag expression: only these scenarios are selected (their dependencies are pulled in unless config.withDeps is false). */
  select?: string;
  /** Each text must appear in a spec parse error. When set, nothing runs. */
  specErrors?: string[];
  /** Each text must appear in a plan error. When set, nothing runs. */
  planErrors?: string[];
  /** Gherkin language for files without a `# language:` header. */
  language?: string;
  /** Ordering and concurrency, judged from the event timestamps (see README "Timing constraints"). */
  order?: string[][];
  neverOverlap?: string[][];
  mustOverlap?: string[][];
  exclusive?: string[];
  maxConcurrency?: number;
  maxConcurrencyOf?: Array<{ ids: string[]; max: number }>;
  /** Number of times each scenario finished (attempts, group re-runs). */
  attempts?: Record<string, number>;
  summary?: { flaky?: number; quarantined?: number; retried?: number };
  /** The final error message of a scenario contains this text. */
  errors?: Record<string, string>;
}

interface Span { start: number; end: number }
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
function peak(spans: Span[]): number {
  const pts = spans.flatMap((x) => [[x.start, 1], [x.end, -1]] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let max = 0;
  for (const [, d] of pts) max = Math.max(max, (cur += d));
  return max;
}

// A test is either <name>.feature + <name>.expected.json, or a folder <name>/ holding several .feature files and
// expected.json (for contracts across files, such as @requires). Inside a folder, spec URIs are relative to the folder.
const tests: Array<{ name: string; root: string; files: string[]; expected: string }> = [
  ...readdirSync(dir)
    .filter((f) => f.endsWith('.feature'))
    .map((f) => ({ name: f, root: dir, files: [f], expected: join(dir, f.replace(/\.feature$/, '.expected.json')) })),
  ...readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => ({
      name: `${e.name}/`,
      root: join(dir, e.name),
      files: readdirSync(join(dir, e.name)).filter((f) => f.endsWith('.feature')).sort(),
      expected: join(dir, e.name, 'expected.json'),
    })),
];

describe('conformance', () => {
  for (const t of tests) {
    it(t.name, async () => {
      expect(existsSync(t.expected), `missing ${t.expected}`).toBe(true);
      const expected = JSON.parse(readFileSync(t.expected, 'utf8')) as Expected;
      const loader = t.root === dir ? dataLoader : createFileDataLoader({ dataDir: fileURLToPath(new URL('../data/', import.meta.url)), rootDir: t.root });
      const specs = await Promise.all(
        t.files.map((f) => parseSpecAsync(readFileSync(join(t.root, f), 'utf8'), f, { dataLoader: loader, ...(expected.language ? { language: expected.language } : {}) })),
      );
      const specErrors = specs.flatMap((sp) => sp.errors.map((e) => (e as { message?: string }).message ?? String(e)));
      if (expected.specErrors) {
        for (const text of expected.specErrors) expect(specErrors.join(' | '), 'spec errors').toContain(text);
        return;
      }
      expect(specErrors).toEqual([]);
      const all = specs.flatMap((sp) => sp.scenarios);
      const selected = expected.select ? selectScenarios(all, { tags: expected.select }) : all;

      const trace: string[] = [];
      const registry = new SupportRegistry();
      registerConformanceSteps(registry, trace);
      if (expected.executor?.stepTimeoutMs !== undefined) registry.defaultTimeoutMs = expected.executor.stepTimeoutMs;
      const bus = new EventBus({ keepHistory: true });
      const plan = buildPlan(all, selected, { workers: 1, ...(expected.config ?? {}) });
      if (expected.planErrors) {
        const messages = plan.errors.map((e) => e.message).join(' | ');
        for (const text of expected.planErrors) expect(messages, 'plan errors').toContain(text);
        return;
      }
      expect(plan.errors).toEqual([]);
      const ex = expected.executor ?? {};
      const result = await new Executor({
        registry,
        bus,
        plan,
        ...(ex.scenarioTimeoutMs !== undefined ? { scenarioTimeoutMs: ex.scenarioTimeoutMs } : {}),
        ...(ex.retry ? { retry: { ...ex.retry, ...(ex.retry.on ? { on: ex.retry.on } : {}) } } : {}),
        ...(ex.strict !== undefined ? { strict: ex.strict } : {}),
        ...(ex.failFast !== undefined ? { failFast: ex.failFast } : {}),
        ...(ex.params ? { params: ex.params } : {}),
      }).execute(selected);

      if (expected.scenarios) expect(Object.fromEntries(result.scenarioStatuses)).toEqual(expected.scenarios);
      if (expected.steps) {
        const actual: Record<string, Status[]> = {};
        for (const e of bus.history!) {
          if (e.type === 'stepFinished' && expected.steps[e.scenarioId]) (actual[e.scenarioId] ??= []).push(e.status);
        }
        expect(actual).toEqual(expected.steps);
      }
      if (expected.trace) expect(trace).toEqual(expected.trace);
      if (expected.traceUnordered) expect([...trace].sort()).toEqual([...expected.traceUnordered].sort());
      if (expected.success !== undefined) expect(result.success).toBe(expected.success);

      // Timing constraints: first start to final finish of each scenario.
      const spans = new Map<string, Span>();
      const finishes = new Map<string, number>();
      for (const e of bus.history!) {
        if (e.type === 'scenarioStarted' && !spans.has(e.scenarioId)) spans.set(e.scenarioId, { start: e.ts, end: e.ts });
        if (e.type === 'scenarioFinished') {
          finishes.set(e.scenarioId, (finishes.get(e.scenarioId) ?? 0) + 1);
          if (!e.willRetry) {
            const sp = spans.get(e.scenarioId);
            if (sp) sp.end = e.ts;
          }
        }
      }
      const span = (id: string) => spans.get(id) ?? expect.fail(`no events for scenario "${id}"`);
      for (const [a, b] of expected.order ?? []) expect(span(a!).end, `${a} must finish before ${b} starts`).toBeLessThanOrEqual(span(b!).start);
      for (const ids of expected.neverOverlap ?? []) {
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(overlaps(span(ids[i]!), span(ids[j]!)), `${ids[i]} and ${ids[j]} must not overlap`).toBe(false);
      }
      for (const [a, b] of expected.mustOverlap ?? []) expect(overlaps(span(a!), span(b!)), `${a} and ${b} must overlap`).toBe(true);
      for (const id of expected.exclusive ?? []) {
        for (const [other, sp] of spans) if (other !== id) expect(overlaps(span(id), sp), `${id} must run alone, but ${other} overlapped it`).toBe(false);
      }
      if (expected.maxConcurrency !== undefined) expect(peak([...spans.values()])).toBeLessThanOrEqual(expected.maxConcurrency);
      for (const g of expected.maxConcurrencyOf ?? []) expect(peak(g.ids.map(span)), `concurrency of ${g.ids.join(',')}`).toBeLessThanOrEqual(g.max);
      if (expected.attempts) expect(Object.fromEntries(Object.keys(expected.attempts).map((id) => [id, finishes.get(id) ?? 0]))).toEqual(expected.attempts);
      if (expected.summary) {
        const done = bus.history!.filter((e): e is Extract<BddrEvent, { type: 'scenarioFinished' }> => e.type === 'scenarioFinished' && !e.willRetry);
        const actual = { flaky: done.filter((e) => e.flaky).length, quarantined: done.filter((e) => e.quarantined && e.status !== 'passed').length, retried: done.filter((e) => e.attempt > 1).length };
        expect(Object.fromEntries(Object.keys(expected.summary).map((k) => [k, actual[k as keyof typeof actual]]))).toEqual(expected.summary);
      }
      for (const [id, text] of Object.entries(expected.errors ?? {})) {
        const last = [...bus.history!].reverse().find((e) => e.type === 'scenarioFinished' && e.scenarioId === id && !e.willRetry);
        const messages = [
          (last as { error?: { message?: string } } | undefined)?.error?.message,
          ...bus.history!.filter((e) => e.type === 'stepFinished' && e.scenarioId === id).map((e) => (e as { error?: { message?: string } }).error?.message),
        ].filter(Boolean);
        expect(messages.join(' | '), `error of ${id}`).toContain(text);
      }
    });
  }
});
