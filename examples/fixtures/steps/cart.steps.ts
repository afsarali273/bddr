import { strict as assert } from 'node:assert';
import { readFile, writeFile } from 'node:fs/promises';
import { Given, Then, When, type StepContext } from '@bddr/runtime';

async function readItems(path: string): Promise<string[]> {
  return JSON.parse(await readFile(path, 'utf8')) as string[];
}

async function readCurrentCart(ctx: StepContext): Promise<string[]> {
  const { path } = await ctx.fixture('cartFile');
  return readItems(path);
}

Given('my cart is empty', async (ctx) => {
  assert.deepEqual(await readCurrentCart(ctx), []);
});

When('I add {string} to my cart', async ({ cartFile }, item: string) => {
  const items = await readItems(cartFile.path);
  items.push(item);
  await writeFile(cartFile.path, JSON.stringify(items));
});

Then('my cart contains only {string}', async ({ cartFile }, item: string) => {
  assert.deepEqual(await readItems(cartFile.path), [item]);
});

Then('checkout is available on attempt {int}', ({ scenario }, attempt: number) => {
  assert.ok(scenario.attempt >= attempt, 'Simulated checkout outage');
});
