import { strict as assert } from 'node:assert';
import { After, Given, Then, setRetryAnalyzer } from '@bddr/runtime';

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason)), { once: true });
  });

Given('I record item {string}', (ctx, item: string) => ctx.state.getOrSet<string[]>('items', () => []).push(item));
Then('{int} items were recorded', (ctx, n: number) => {
  const items = ctx.state.get<string[]>('items');
  assert.equal(items.length, n);
  assert.equal(items[4], 'row-5 of 5');
});

Given('a {int} ms task number {int}', async (ctx, ms: number, i: number) => {
  const spans = ctx.state.getOrSet<Array<[number, number]>>('spans', () => []);
  const start = Date.now();
  await sleep(ms);
  spans[i - 1] = [start, Date.now()];
});
Then('the {int} tasks overlapped', (ctx, n: number) => {
  const spans = ctx.state.get<Array<[number, number]>>('spans');
  assert.equal(spans.filter(Boolean).length, n);
  const wall = Math.max(...spans.map((s) => s[1])) - Math.min(...spans.map((s) => s[0]));
  assert.ok(wall < n * 100 * 0.6, `wall ${wall}ms means the repetitions did not run concurrently`);
});

Given('a job that is ready after {int} checks', (ctx, n: number) => ctx.state.set('needed', n));
Then('the job is ready', (ctx) => {
  const checks = ctx.state.getOrSet<number[]>('checks', () => []);
  checks.push(Date.now());
  if (checks.length < ctx.state.get<number>('needed')) throw new Error(`not ready after ${checks.length} check(s)`);
});
Then('the waits between checks grew from {int} ms to {int} ms', (ctx, first: number, second: number) => {
  const c = ctx.state.get<number[]>('checks');
  const gaps = [c[1]! - c[0]!, c[2]! - c[1]!];
  ctx.log.info(`gaps between checks: ${gaps.join(', ')} ms`);
  assert.ok(gaps[0]! >= first - 5 && gaps[1]! >= second - 5, `gaps ${gaps.join(', ')}`);
});

const attempts = new Map<string, number>();
const count = (key: string) => {
  const n = (attempts.get(key) ?? 0) + 1;
  attempts.set(key, n);
  return n;
};
Then('a step that passes on its third attempt', (ctx) => {
  if (count(`step:${ctx.scenario.id}`) < 3) throw new Error('not yet');
});
Then('the first attempt of this scenario fails', (ctx) => {
  if (ctx.scenario.attempt === 1) throw new Error('transient failure on attempt 1');
});
Then('the group run is counted', (ctx) => void count(`group:${ctx.scenario.id}`));
Then('this fails on the first group attempt', (ctx) => {
  if (count(`group:${ctx.scenario.id}`) === 1) throw new Error('first group attempt fails');
});
Then('this always fails with {string}', (_ctx, msg: string) => {
  throw new Error(msg);
});
Then('the first attempt fails with {string}', (ctx, msg: string) => {
  if (ctx.scenario.attempt === 1) throw new Error(msg);
});
Then('all is well', () => {});

// Custom retry decision (like TestNG's IRetryAnalyzer)
setRetryAnalyzer(({ error }) => !String((error as Error)?.message).includes('NO-RETRY'));

Given('a step that takes {int} ms', (ctx, ms: number) => sleep(ms, ctx.signal));
Given('a cancellable step that takes {int} ms', (ctx, ms: number) => sleep(ms, ctx.signal));
After({ tags: '@cancel' }, (ctx) => ctx.log.info(`cleanup ran for ${ctx.scenario.name}`));
