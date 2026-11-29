import { strict as assert } from 'node:assert';
import { Given, Then, When } from '@bddr/runtime';

const PRICES: Record<string, number> = {};
Given('the prices apple {float}, pear {float}, melon {float}, kiwi gold {float}', (_c, a: number, p: number, m: number, k: number) => {
  Object.assign(PRICES, { apple: a, pear: p, melon: m, 'kiwi, gold': k });
});
When('I buy {int} {string}', (ctx, qty: number, product: string) => {
  assert.ok(product in PRICES, `unknown product ${product}`);
  ctx.state.set('paid', Math.round(qty * PRICES[product]! * 100) / 100);
});
Then('I pay {float}', (ctx, total: number) => assert.equal(ctx.state.get('paid'), total));
Then('nothing', () => {});
