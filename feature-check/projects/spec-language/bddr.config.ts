import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: ['features/**/*.feature', 'features/**/*.feature.md'],
  steps: 'steps/**/*.ts',
  reporters: [['console', { colors: false }]],
  params: { currency: 'EUR' },
});
