import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  reporters: [['console', { colors: false }]],
  params: { region: 'sg' },
  plugins: [{ name: 'fakeui', setup() {} }],
  workers: 3,
  groups: { shop: { mode: 'serial' } },
  projects: [
    { name: 'seed', features: 'features/00-seed.feature' },
    { name: 'chromium', dependsOn: ['seed'], tags: '@ui or @api', params: { browser: 'chromium' }, use: { fakeui: { width: 1280 } } },
    { name: 'firefox', dependsOn: ['seed'], tags: '@ui', params: { browser: 'firefox' }, use: { fakeui: { width: 800 } } },
  ],
});
