import { strict as assert } from 'node:assert';
import { Before, Then } from '@bddr/runtime';

// ctx.project is { name, use } for the copy that is running; ctx.params already holds the project's params.
Before({ tags: '@ui' }, (ctx) => ctx.log.debug(`project ${ctx.project?.name}, browser ${ctx.params['browser'] ?? '(from use)'}`));

// Without these params (e.g. with --matrix) the plugin defaults apply: Playwright's 1280px viewport, the en-GB locale.
Then('the page is at most as wide as the project allows', ({ page, params }) => {
  const max = Number(params['maxWidth'] ?? 1280);
  const width = page.viewportSize()?.width ?? 0;
  assert.ok(width <= max, `viewport ${width}px is wider than ${max}px`);
});

Then("the browser uses the project's language", async ({ page, params }) => {
  assert.equal(await page.evaluate(() => navigator.language), params['locale'] ?? 'en-GB');
});
