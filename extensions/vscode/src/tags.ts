/** Tag text is also the completion example. The same key can mean different things on a step. */
export const scenarioTags = {
  '@id:checkout': 'Give the scenario a stable dependency and rerun ID.',
  '@group:checkout': 'Join the named execution group.',
  '@dependsOn:seed': 'Wait for a scenario ID. Append :soft to run even after failure.',
  '@dependsOn:group:setup': 'Wait for the setup group.',
  '@requires:setup.feature': 'Wait for the scenarios in another feature. Append :soft for a soft requirement.',
  '@serial': 'Run feature or rule scenarios in file order.',
  '@parallel': 'Allow parallel scenarios in this feature or rule.',
  '@lock:payments-db': 'Serialize access to this named resource.',
  '@exclusive': 'Run without another scenario running concurrently.',
  '@priority:1': 'Order ready work by priority. Smaller numbers start earlier.',
  '@retry:2': 'Retry a failing scenario up to two times.',
  '@noRetry': 'Disable scenario retries.',
  '@quarantine': 'Record failures without failing the run.',
  '@timeout:2m': 'Set the scenario time budget.',
  '@stepRetry:2': 'Default extra attempts for each step.',
  '@stepDelay:500ms': 'Default delay between step attempts.',
  '@stepTimeout:10s': 'Default timeout per step.',
  '@data:accounts.csv': 'Expand rows from an external data file.',
  '@dataField:user=email': 'Map a scenario placeholder to a source column.',
  '@reuseContext': 'Playwright plugin: share a browser context across a serial journey.',
  '@freshContext': 'Playwright plugin: request a fresh browser context.',
  '@reuseSession': 'Selenium plugin: share a browser session across a serial journey.',
  '@freshSession': 'Selenium plugin: request a fresh browser session.',
};
export const stepTags = {
  '@repeat:3': 'Run the step three times.',
  '@retry:2': 'Retry this failing step up to two times.',
  '@delay:500ms': 'Pause between repetitions or retries.',
  '@timeout:10s': 'Set the time limit for each step attempt.',
  '@backoff:2': 'Multiply the delay after each retry. Use with @retry.',
  '@concurrency:2': 'Run repetitions concurrently. Use with @repeat.',
};
export const stepPrefix = /^\s*(?:Given|When|Then|And|But|\*)\s+/i;
export function tagsFor(line: string) {
  if (/^\s*@/.test(line)) return scenarioTags;
  if (stepPrefix.test(line)) return stepTags;
  return undefined;
}
