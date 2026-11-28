import { strict as assert } from 'node:assert';
import { Before, Then } from '@bddr/runtime';

// ctx.project is { name, use } for the copy that is running; ctx.params already holds the project's params.
Before({ tags: '@ui' }, (ctx) => ctx.log.debug(`project ${ctx.project?.name}`));

// No browser: the setup project only needs the local shop.
Then('the shop answers on {string}', async ({ shop }, path: string) => {
  const res = await fetch(`${shop.url}${path}`);
  assert.equal(res.status, 200);
});

// Without a maxWidth param (e.g. with --matrix) the plugin's 1280px window applies.
Then('the window is at most as wide as the project allows', async ({ driver, params }) => {
  const max = Number(params['maxWidth'] ?? 1280);
  const { width } = await driver.manage().window().getRect();
  assert.ok(width <= max, `window ${width}px is wider than ${max}px`);
});
