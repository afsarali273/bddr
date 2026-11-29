import { defineConfig } from '@bddr/cli';

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  reporters: [['console', { colors: false }]],
  workers: 4,
  groups: {
    serialg: { mode: 'serial' },
    capped: { mode: 'parallel', workers: 2 },
    early: {},
    late: { dependsOn: ['early'] },
    billing: { mode: 'serial', match: '@billing' }, // membership from a tag expression
  },
});
