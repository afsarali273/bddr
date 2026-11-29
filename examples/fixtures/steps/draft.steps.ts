import { strict as assert } from 'node:assert';
import { Given, Then } from '@bddr/runtime';

Given('the draft starts empty', ({ checkoutDraft }) => {
  assert.deepEqual(checkoutDraft.items, []);
});

Given('I add {string} to the checkout draft', ({ checkoutDraft }, item: string) => {
  checkoutDraft.items.push(item);
});

Then('the checkout draft still contains {string}', ({ checkoutDraft }, item: string) => {
  assert.deepEqual(checkoutDraft.items, [item]);
});
