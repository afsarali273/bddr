import { defineConfig } from '@bddr/cli';

// Everything at once: projects with a dependency, groups (serial + dependsOn + tag-matched), @serial feature,
// locks, @exclusive, retries, quarantine, hard/soft dependencies, priorities.
export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  reporters: [['console', { colors: false }]],
  workers: 4,
  params: { broken: 'no' },
  groups: {
    shop: { mode: 'serial', match: '@shop' },
    reports: { dependsOn: ['shop'] },
  },
  projects: [
    { name: 'seed', features: 'features/00-seed.feature' },
    { name: 'a', features: 'features/[1-9]*.feature', dependsOn: ['seed'], params: { who: 'a' } },
    { name: 'b', features: 'features/[1-9]*.feature', dependsOn: ['seed'], params: { who: 'b' } },
  ],
  profiles: {
    solo: { workers: 1 },
    par: { projectMode: 'parallel' },
  },
});
