import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: ['support/**/*.ts', 'steps/**/*.ts'],
  workers: 2,
  reporters: ['console', 'html:reports/report.html', 'ndjson:reports/events.ndjson'],
});
