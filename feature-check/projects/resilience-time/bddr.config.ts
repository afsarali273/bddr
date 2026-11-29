import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  reporters: [['console', { colors: false }]],
  workers: 2,
  groups: {
    flakygroup: { mode: 'serial', retry: 1, retryMembers: 'failed' }, // only the failed member re-runs
    budget: { mode: 'serial', timeout: '300ms' }, // the whole group must finish in 300 ms
  },
});
