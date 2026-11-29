import { Given } from '@bddr/runtime';

Given('it takes {int} ms', (ctx, ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)).then(() => ctx.log.debug(`slept ${ms}`)));
