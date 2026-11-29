import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineFixture } from '@bddr/runtime';

declare module '@bddr/runtime' {
  interface Fixtures {
    cartScratchDir: string;
    cartFile: { directory: string; path: string };
  }
}

defineFixture('cartScratchDir', () => mkdtemp(join(tmpdir(), 'bddr-carts-')), {
  scope: 'worker',
  teardown: (directory) => rm(directory, { recursive: true, force: true }),
});

defineFixture('cartFile', async ({ cartScratchDir }) => {
  const directory = await mkdtemp(join(cartScratchDir, 'cart-'));
  const path = join(directory, 'items.json');
  await writeFile(path, '[]');
  return { directory, path };
}, {
  scope: 'scenario',
  async teardown(cart, { status, ctx }) {
    try {
      if (status === 'failed') {
        ctx.attach(await readFile(cart.path, 'utf8'), 'application/json', 'cart-at-failure.json');
      }
    } finally {
      await rm(cart.directory, { recursive: true, force: true });
    }
  },
});
