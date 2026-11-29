import { Given, Then } from '@bddr/runtime';

Given('it takes {int} ms', (ctx, ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)).then(() => ctx.log.debug(`slept ${ms}`)));
Given('I export {string}', (ctx, v: string) => ctx.export('value', v));
Then('the seed export is {string}', (ctx, v: string) => {
  if (ctx.from('seed@seed').get<string>('value') !== v) throw new Error('seed export missing');
});
Then('the export of {string} is {string}', (ctx, id: string, v: string) => {
  if (ctx.from(id).get<string>('value') !== v) throw new Error(`export of ${id} missing`);
});
Then('the service is healthy', (ctx) => {
  if (ctx.params['broken'] === 'yes') throw new Error(`service down for project ${ctx.project?.name}`);
});
Then('the first attempt fails', (ctx) => {
  if (ctx.scenario.attempt === 1) throw new Error('transient');
});
Then('this always fails', () => {
  throw new Error('known bug');
});
Then('reading the seed export by its plain id explains the project suffix', (ctx) => {
  try {
    ctx.from('seed');
  } catch (e) {
    if (!(e as Error).message.includes('"seed@seed"')) throw new Error(`no hint: ${(e as Error).message}`);
    return;
  }
  throw new Error('plain id of another project should not resolve');
});
