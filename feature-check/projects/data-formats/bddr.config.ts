import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  dataDir: 'data',
  reporters: [['console', { colors: false }]],
  profiles: { qa: {} }, // with -p qa, data/qa/<file> wins over data/<file>
});
