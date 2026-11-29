import { writeFileSync } from 'node:fs';
import { Given } from '@bddr/runtime';

// -D marker=<file>: written when the step starts, so a test knows a worker is busy before it sends the signal.
Given('a step that takes 10 s', (ctx) => {
  if (ctx.params['marker']) writeFileSync(ctx.params['marker'], 'started');
  return new Promise<void>((resolve) => setTimeout(resolve, 10_000));
});
