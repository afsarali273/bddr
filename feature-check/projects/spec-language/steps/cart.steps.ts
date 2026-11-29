import { strict as assert } from 'node:assert';
import { Given, Then, When, defineParameterType, type DataTable, type StepContext } from '@bddr/runtime';

// Custom parameter type: "18.00 EUR" -> { amount, currency }
defineParameterType({
  name: 'money',
  regexp: /\d+\.\d{2} [A-Z]{3}/,
  transformer: (s: string) => ({ amount: Number(s.split(' ')[0]), currency: s.split(' ')[1]! }),
});

const items = (ctx: StepContext) => ctx.state.get<number>('items');

Given('a cart with {int} items', (ctx, n: number) => {
  ctx.state.set('items', n);
  ctx.state.set('total', n * 10);
});
When('I apply a discount of {int}%', (ctx, pct: number) => ctx.state.set('total', ctx.state.get<number>('total') * (1 - pct / 100)));
Then('the total is {money}', (ctx, m: { amount: number; currency: string }) => {
  assert.equal(m.currency, ctx.params['currency']);
  assert.equal(ctx.state.get<number>('total'), m.amount);
});
Then('the scenario meta {string} is {string}', (ctx, key: string, value: string) => assert.equal(ctx.scenario.meta[key], value));

Given('these products:', (ctx, table: DataTable) => ctx.state.set('rows', table.hashes()));
Then('the table total is {float}', (ctx, total: number) => {
  const sum = ctx.state.get<Array<{ price: string }>>('rows').reduce((a, r) => a + Number(r.price), 0);
  assert.equal(sum, total);
});
Given('this JSON:', (ctx, doc: string) => ctx.state.set('json', JSON.parse(String(doc))));
Then('the JSON has {int} items', (ctx, n: number) => assert.equal(ctx.state.get<{ items: number }>('json').items, n));

// Regular expression step
When(/^I add (\d+) items$/, (ctx, n: string) => ctx.state.set('items', items(ctx) + Number(n)));
Then('the cart has {int} items', (ctx, n: number) => assert.equal(items(ctx), n));

// French steps (Gherkin keywords are localised; step text is whatever you write)
Given('un panier avec {int} articles', (ctx, n: number) => ctx.state.set('items', n));
When("j'ajoute {int} article", (ctx, n: number) => ctx.state.set('items', items(ctx) + n));
Then('le panier contient {int} articles', (ctx, n: number) => assert.equal(items(ctx), n));

// Scoped steps: same text, chosen by the scenario's tags
Then('the VAT rate is {int}%', { tags: '@eu' }, (_ctx, pct: number) => assert.equal(pct, 20));
Then('the VAT rate is {int}%', { tags: '@us' }, (_ctx, pct: number) => assert.equal(pct, 7));

// Ambiguity on purpose (negative/ambiguous.feature)
Given('a twice defined step', () => {});
Given(/^a twice defined (step)$/, () => {});
