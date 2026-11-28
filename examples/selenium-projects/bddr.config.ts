import { defineConfig } from '@bddr/cli';
import { selenium } from '@bddr/selenium';

/**
 * One run, several browsers (projects). Every @ui scenario runs on Chrome, Firefox and a narrow Chrome window; the
 * setup project runs first. Each project's `use.selenium` is merged over the plugin options below, so a Selenium
 * Grid is one line: selenium({ server: 'http://grid:4444' }) or -D server=http://grid:4444.
 *
 *   npx bddr                       every project
 *   npx bddr --project firefox     firefox (+ setup, which it depends on)
 *   npx bddr plan                  how many scenarios each project runs
 *   npx bddr --matrix browser=chrome,edge   projects from params instead of the list below
 */
export default defineConfig({
  features: 'features/**/*.feature',
  steps: ['steps/**/*.ts', 'support/**/*.ts'],
  plugins: [
    selenium({
      screenshot: 'only-on-failure',
      windowSize: { width: 1280, height: 800 },
      pageLoadTimeoutMs: 20_000,
      waitTimeoutMs: 8_000,
    }),
  ],
  workers: 3,
  reporters: ['console', 'html:reports/report.html', 'junit:reports/junit.xml'],
  projects: [
    { name: 'setup', tags: '@setup' },
    { name: 'chrome', dependsOn: ['setup'], tags: '@ui', use: { selenium: { browser: 'chrome' } } },
    { name: 'firefox', dependsOn: ['setup'], tags: '@ui', use: { selenium: { browser: 'firefox' } } },
    {
      name: 'chrome-narrow',
      dependsOn: ['setup'],
      tags: '@ui',
      params: { maxWidth: '500' },
      use: { selenium: { browser: 'chrome', windowSize: { width: 480, height: 900 } } },
    },
  ],
});
