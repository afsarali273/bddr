/** What this round of feature testing found, and what happened to it. Shown in the report. */
export const FINDINGS = [
  {
    text: 'A step with `{{i}}` outside quotes (`task number {{i}} @repeat:6` with `{int}`) was reported as undefined, because only the template text was matched. The executor and `bddr validate` now match the first repetition when the template does not match.',
    status: 'Fixed (runtime + validate, unit tests added)',
  },
  {
    text: 'The console printed `PASSED` for a run whose specs had parse errors (for example a missing @data file), although the exit code was 2.',
    status: 'Fixed (console now ends with `ERROR: n spec problem(s)`)',
  },
  {
    text: 'Live in Chrome 153, Chrome\'s password manager shows a "password found in a data breach" dialog after a login form is submitted; it took the next click away from the page (SauceDemo add-to-cart failed 4 of 4 times in a direct reproduction, 0 of 4 with the password manager off).',
    status: 'Fixed: `@bddr/selenium` now turns the password manager and leak detection off for Chrome and Edge by default (own prefs still win; test added); the showcase sets the same prefs for 0.1.1',
  },
  {
    text: 'Selenium showcase steps were fragile against the live sites: Enter in the key-press page submits its form (page reload), elements went stale while being read, checkboxes and product lists were read before the page had rendered them, and sorting opened a native drop-down.',
    status: 'Fixed in the example (keys sent to the page, stale-safe reads, waits for content); 6 runs in a row 33/33 without retries',
  },
  {
    text: '`bddr validate` checks every scenario of the configured spec files, also ones the config\'s `tags` exclude: `examples/basic` has a `@wip` scenario with a not-yet-written step, so validate reports 1 error although `bddr run` never runs it. Possible change: report such steps as warnings, or validate only the selection.',
    status: 'Open: owner decision',
  },
  {
    text: 'A shard that gets no scenarios writes no events file, so `bddr report shard-*.ndjson` must skip missing files (seen with the deps-project, which is one dependency cluster).',
    status: 'Known (documented on the Sharding page); open design question',
  },
];
