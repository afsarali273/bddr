import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  reporters: ['progress'],
  projects: [{ name: 'a' }, { name: 'b' }],
});
