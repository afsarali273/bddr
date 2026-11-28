import { Given, defineFixture, projectOptions, type StepContext } from '@bddr/runtime';

// Reads its project settings like the real plugins do (use.fakeui); a worker fixture, so one per project per worker.
defineFixture('screen', (ctx) => ({ browser: ctx.params['browser'], width: projectOptions(ctx, 'fakeui', { width: 0 }).width }), { scope: 'worker' });

Given('I record {string}', (ctx: StepContext, what: string) => ctx.log.info(`recorded ${what} in ${ctx.project?.name}`));
Given('I log in with the current browser', async (ctx: StepContext) => {
  const screen = await ctx.fixture<{ browser: string; width: number }>('screen');
  ctx.export('session', `${screen.browser}@${screen.width}`);
});
Given('the session from {string} is for the current browser', (ctx: StepContext, id: string) => {
  const session = ctx.from(id).get<string>('session');
  if (!session.startsWith(`${ctx.params['browser']}@`)) throw new Error(`wrong session ${session} in ${ctx.project?.name}`);
});
Given('the page fails on {string}', (ctx: StepContext, flag: string) => {
  if (ctx.params['browser'] === 'firefox' && ctx.params['bug'] !== 'fixed') throw new Error(`${flag} in ${ctx.project?.name}`);
});
