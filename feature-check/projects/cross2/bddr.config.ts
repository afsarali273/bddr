import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  dataDir: 'data',
  reporters: [['console', { colors: false }]],
  workers: 3,
  params: { crash: 'no' },
  groups: {
    flow: { mode: 'serial', retry: 1, retryMembers: 'failed' },
    budget: { mode: 'serial', timeout: '400ms' },
  },
  projects: [
    { name: 'p1', params: { region: 'sg' } },
    { name: 'p2', params: { region: 'eu' }, tags: 'not @p1-only' },
  ],
  profiles: { allSerial: { featureMode: 'serial' } },
});
