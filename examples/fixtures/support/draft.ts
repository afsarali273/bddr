import { defineFixture } from '@bddr/runtime';

interface CheckoutDraft {
  items: string[];
}

declare module '@bddr/runtime' {
  interface Fixtures {
    checkoutDraft: CheckoutDraft;
  }
}

defineFixture('checkoutDraft', () => ({ items: [] }), {
  scope: 'feature',
  afterScenario(draft, { status, ctx }) {
    ctx.attach(JSON.stringify({ status, items: draft.items }), 'application/json', 'draft-snapshot.json');
  },
});
