import { Given } from '@bddr/runtime';

Given('the {word} service responds in {int} ms', async (_ctx, _service: string, ms: number) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
});
