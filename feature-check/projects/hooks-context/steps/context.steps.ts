import { strict as assert } from 'node:assert';
import { CONTEXT, Given, Steps, Then, When, defineFixture, type StepContext } from '@bddr/runtime';

let scenarioFixtures = 0;
let featureFixtures = 0;
let workerFixtures = 0;
defineFixture('perScenario', () => ++scenarioFixtures);
defineFixture('perFeature', () => ++featureFixtures, { scope: 'feature' });
defineFixture('perWorker', () => ++workerFixtures, { scope: 'worker' });

Given('the run, group and feature stores are visible', (ctx) => {
  assert.equal(ctx.run.get('seed'), 'run-seed');
  assert.equal(ctx.groups['shop']!.get('g'), 'group-shop');
  assert.equal(ctx.feature.get('f'), 'Lifecycle');
  ctx.state.set('mine', true);
});
When('I export the order id {string}', (ctx, id: string) => ctx.export('orderId', id));
Then('the scenario store starts empty', (ctx) => assert.equal(ctx.state.has('other'), false));
Then('the params are env {string} and region {string}', (ctx, env: string, region: string) => {
  assert.equal(ctx.params['env'], env);
  assert.equal(ctx.params['region'], region);
});
Then('{string} exported the order id {string}', (ctx, from: string, id: string) => assert.equal(ctx.from(from).get('orderId'), id));

Then('the scenario fixture is fresh and the feature fixture is shared', async ({ perScenario, perFeature, perWorker, log }) => {
  log.info(`fixtures scenario=${perScenario} feature=${perFeature} worker=${perWorker}`);
  assert.equal(perFeature, 1, 'one feature fixture for the whole feature');
  assert.equal(perWorker, 1, 'one worker fixture for the process');
});

/** Dependency injection: one Counter per scenario, receives the context. */
export class Counter {
  static inject = [CONTEXT] as const;
  value = 0;
  constructor(readonly ctx: StepContext) {}
}
@Steps()
export class CounterSteps {
  static inject = [Counter] as const;
  constructor(private counter: Counter) {}
  @Given('the counter service is injected')
  injected() {
    this.counter.value++;
    assert.equal(this.counter.value, 1);
    assert.ok(this.counter.ctx.scenario.name.startsWith('Fixtures'));
  }
}

Then('soft checks report {int} failures together', (ctx, _n: number) => {
  ctx.soft.check(1 + 1 === 2, 'arithmetic works');
  ctx.soft.check(false, 'first soft failure');
  ctx.soft.check(false, 'second soft failure');
});

Then('I log at every level and attach a file and an image', (ctx) => {
  ctx.log.debug('a debug line');
  ctx.log.info('an info line', { orderId: 'A-1' });
  ctx.log.warn('a warning');
  ctx.log.error('an error line (not a failure)');
  ctx.attach('{"ok":true}', 'application/json', 'payload.json');
  ctx.log.image('a 1x1 png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
});

let calls = 0;
Then('a step that passes on its 3rd call', { retry: 3, timeoutMs: 2000 }, () => {
  calls++;
  if (calls < 3) throw new Error(`call ${calls}`);
});
Then('a step with a 100 ms timeout that takes 500 ms', { timeoutMs: 100 }, () => new Promise((r) => setTimeout(r, 500)));
Then('nothing', () => {});
