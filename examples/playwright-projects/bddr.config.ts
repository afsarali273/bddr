import { defineConfig } from '@bddr/cli';
import { playwright } from '@bddr/playwright';

/**
 * One run, several configurations (projects). Every @ui scenario runs on Chromium, Firefox and a phone; the API
 * scenarios run once; the setup project runs first. The core knows nothing about browsers: each project's
 * `use.playwright` is merged over the plugin options below.
 *
 *   npx bddr                                 every project
 *   npx bddr --project firefox               firefox (+ setup, which it depends on)
 *   npx bddr --profile smoke --project chromium --project firefox   one login check on both browsers
 *   npx bddr plan                            how many scenarios each project runs
 *   npx bddr --matrix browser=chromium,webkit  projects from params instead of the list below
 */
export default defineConfig({
  features: 'features/**/*.feature',
  steps: ['steps/**/*.ts', 'support/**/*.ts'],
  plugins: [
    playwright({
      screenshot: 'only-on-failure',
      trace: 'only-on-failure',
      actionTimeoutMs: 5000,
      outputDir: 'reports/playwright',
      context: { locale: 'en-GB' },
    }),
  ],
  workers: 4,
  reporters: ['console', 'html:reports/report.html', 'junit:reports/junit.xml'],
  profiles: {
    smoke: { tags: '@smoke', workers: 2, reporters: ['console', 'html:reports/smoke.html'] },
    ci: { workers: 2, reporters: ['console', 'junit:reports/ci-junit.xml'] },
  },
  groups: { checkout: { mode: 'serial' } }, // one checkout scenario at a time within each project
  projects: [
    { name: 'setup', tags: '@setup' },
    { name: 'api', tags: '@api' },
    {
      name: 'chromium',
      dependsOn: ['setup'],
      tags: '@ui',
      params: { maxWidth: '1280', locale: 'en-GB' },
      use: { playwright: { browser: 'chromium', context: { viewport: { width: 1280, height: 800 } } } },
    },
    {
      name: 'firefox',
      dependsOn: ['setup'],
      tags: '@ui',
      params: { maxWidth: '1280', locale: 'en-GB' },
      use: { playwright: { browser: 'firefox', context: { viewport: { width: 1280, height: 800 } } } },
    },
    {
      name: 'mobile',
      dependsOn: ['setup'],
      tags: '@ui',
      params: { maxWidth: '500', locale: 'de-DE' },
      use: { playwright: { device: 'Pixel 7', context: { locale: 'de-DE' } } },
    },
  ],
});
