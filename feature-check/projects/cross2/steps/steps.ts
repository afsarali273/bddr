import { appendFileSync } from 'node:fs';
import { AfterAll, AfterFeature, BeforeAll, BeforeFeature, Given, Then } from '@bddr/runtime';

const trace = (ctx: { params: Record<string, string> }, line: string) => {
  if (ctx.params['trace']) appendFileSync(ctx.params['trace'], `${line}\n`);
};
BeforeAll((ctx) => trace(ctx, `beforeAll ${process.env['BDDR_WORKER_ID'] ?? 'parent'}`));
AfterAll((ctx) => trace(ctx, `afterAll ${process.env['BDDR_WORKER_ID'] ?? 'parent'}`));
BeforeFeature((ctx) => trace(ctx, `beforeFeature ${ctx.project?.name}`));
AfterFeature((ctx) => trace(ctx, `afterFeature ${ctx.project?.name}`));

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const counts = new Map<string, number>();
const bump = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1).get(key)!;

Given('it takes {int} ms', (_ctx, ms: number) => sleep(ms));
Then('the user {string} is valid', (ctx, name: string) => {
  if (name === 'bad' && ctx.params['region'] === 'eu') throw new Error('bad user in eu');
});
Then('it fails on the first attempt only when {int} is even', (ctx, n: number) => {
  if (n % 2 === 0 && ctx.scenario.attempt === 1) throw new Error(`transient ${n}`);
});
Then('this member fails on the first group attempt', (ctx) => {
  if (bump(`g:${ctx.scenario.id}`) === 1) throw new Error('first group attempt');
});
Then('the worker crashes if crash=yes', (ctx) => {
  if (ctx.params['crash'] === 'yes') process.exit(3);
});
Then('this always fails', () => {
  throw new Error('always');
});
Then('it records the time', (ctx) => ctx.log.info(`mark ${Date.now()}`));
