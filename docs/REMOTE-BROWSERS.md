# Remote browsers with bddr

bddr runs the feature files and steps on your machine or CI agent. The provider runs the browser session. Put the
connection settings in `projects[].use.selenium` or `projects[].use.playwright` to run local and remote projects in
the same command. You can also pass the same settings directly to the plugin when all scenarios use one endpoint.

![A terminal connects through a cloud server to three browser windows](../website/assets/img/remote-browser-grid.jpg)

The [illustrated docs page](../website/docs/remote-browsers.html) has walkthroughs, feature and step code, and captured output.

## Plugin options and project overrides

Both use the same pattern. The `plugins` array registers `selenium()` or `playwright()` and sets defaults for the run.
`projects[].use` supplies overrides for one named project. For a remote-only run, configure the plugin directly and
omit `projects`. For a run with local and cloud targets, keep the endpoint in the cloud project's `use` block so the
local project uses its own browser. See the [complete single-target configs](../website/docs/remote-browsers.html#single-target-configurations).

## Selenium Grid and WebDriver clouds

Set `server` to the provider's WebDriver endpoint. For a self-hosted Selenium Grid use its HTTP URL, for example
`http://localhost:4444`. Use the exact endpoint path and authentication format specified by a cloud provider.
With the default `capabilityMode: 'merge'`, bddr uses `browser`, `headless` and `args` to build the request and
includes `capabilities` in it.

Use `capabilityMode: 'passthrough'` with a complete provider capability object to preserve the selected browser,
version, platform and vendor extension keys. Selenium's JavaScript client still performs its normal W3C serialization.

```ts
import { defineConfig } from '@bddr/cli';
import { selenium } from '@bddr/selenium';

const server = process.env.WEBDRIVER_URL;
const capabilityJson = process.env.WEBDRIVER_CAPABILITIES;
if (!server || !capabilityJson) throw new Error('Set WEBDRIVER_URL and WEBDRIVER_CAPABILITIES');
const capabilities = JSON.parse(capabilityJson);

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  plugins: [selenium()],
  projects: [
    { name: 'local', use: { selenium: { browser: 'chrome' } } },
    { name: 'cloud', use: { selenium: { server, capabilityMode: 'passthrough', capabilities } } },
  ],
});
```

Set both environment variables before loading this config. Run `npx bddr run --project cloud` to select cloud or
`npx bddr run` to run both projects.

In passthrough mode, `capabilities.browserName` is required. `browser`, `headless`, `args` and the `-D browser` /
`-D headed` overrides apply in merge mode. Endpoint precedence in passthrough mode is `newDriver({ server })`,
`-D server`, plugin/project `server`, then `SELENIUM_REMOTE_URL`. You can supply additional `newDriver` capabilities
to replace individual top-level capability keys for that session. The provider decides which W3C and vendor keys it
accepts. See Selenium's [JavaScript Builder API](https://www.selenium.dev/selenium/docs/api/javascript/Builder.html).

For example, a BrowserStack WebDriver capability object can include `browserName`, `browserVersion` and a nested
`bstack:options` object with platform settings. Set `WEBDRIVER_CAPABILITIES` to the full JSON object from the
[provider's Selenium guide](https://www.browserstack.com/docs/automate/selenium/select-browsers-and-devices).

## Playwright WebSocket and CDP

For a native Playwright endpoint use `connect.wsEndpoint` and put connection options such as `headers`, `timeout`
and `exposeNetwork` under `connect.options`. Some clouds encode capabilities into the URL. For example, BrowserStack
documents a JSON `caps` query parameter. Build the endpoint according to the provider's instructions and pass the
result as `wsEndpoint`. Match the client/server Playwright versions as specified by the provider.

For a Chromium CDP endpoint, set `cdpUrl` and pass headers, timeout and other options supported by your Playwright
version in `cdpOptions`. Use one connection method per project. Playwright uses the WebSocket `connect` configuration
first if both are present. CDP supports Chromium browsers and has more limited Playwright feature coverage than the
native protocol. See [Playwright BrowserType](https://playwright.dev/docs/api/class-browsertype) and
[BrowserStack Playwright capabilities](https://www.browserstack.com/docs/automate/playwright/playwright-capabilities).

```ts
import { defineConfig } from '@bddr/cli';
import { playwright } from '@bddr/playwright';

const wsEndpoint = process.env.PLAYWRIGHT_WS_ENDPOINT;
if (!wsEndpoint) throw new Error('Set PLAYWRIGHT_WS_ENDPOINT');

export default defineConfig({
  features: 'features/**/*.feature',
  steps: 'steps/**/*.ts',
  plugins: [playwright()],
  projects: [
    { name: 'local', use: { playwright: { browser: 'chromium' } } },
    {
      name: 'cloud',
      use: { playwright: { browser: 'chromium', connect: { wsEndpoint, options: { timeout: 30_000 } } } },
    },
  ],
});
```

Set `PLAYWRIGHT_WS_ENDPOINT` before loading this config. Run `npx bddr run --project cloud` for just the remote browser,
`npx bddr run --project local` for just the local browser, or `npx bddr run` for both.

For an authenticated CDP example, see the [complete CDP configuration](../website/docs/remote-browsers.html#connect-to-a-chromium-cdp-endpoint).

## Verified example output

From `examples/selenium-projects`, point the two Chrome projects at a Grid on the same host as the example shop.

```sh
npx bddr run --project chrome --project chrome-narrow -D server=http://127.0.0.1:4444
```

The verified Grid 4.39.0 run used Chrome 158 with a matching driver. Its output included the setup project and both Chrome projects.

```text
Layout per project [chrome-narrow]  features/layout.feature
  ✔ The window fits the project [chrome-narrow] :5 1378ms

13 scenarios (13 passed)
33 steps (33 passed)
4.88s

PASSED
```

![The actual Grid run report shows passing results for setup, Chrome and narrow Chrome](../website/assets/img/selenium-grid-run-report.png)

From `examples/playwright-projects`, a Chromium browser server launched with `chromium.launchServer()` can be wired into
the existing Chromium project by setting `PLAYWRIGHT_WS_ENDPOINT` to its URL and running the following command.

```sh
npx bddr run --project chromium \
  --set "projects.chromium.use.playwright.connect.wsEndpoint=$PLAYWRIGHT_WS_ENDPOINT"
```

The verified WebSocket run included the setup dependency.

```text
6 scenarios (6 passed)
17 steps (17 passed)
0.78s

PASSED
```

## Playwright via Selenium Grid 4

Playwright offers an [experimental Selenium Grid integration](https://playwright.dev/docs/selenium-grid) for Google
Chrome and Microsoft Edge. Use a Playwright launch project, with `browser: 'chromium'` and `channel: 'chrome'` or
`'msedge'`. Export the Grid URL for the run, along with any provider-specific JSON capabilities or headers. The Grid
must expose a CDP endpoint that the bddr runner can reach.

```ts
// In a bddr config that loads playwright()
projects: [{ name: 'grid', use: { playwright: { browser: 'chromium', channel: 'chrome' } } }],
```

```sh
SELENIUM_REMOTE_URL='http://localhost:4444' \
SELENIUM_REMOTE_CAPABILITIES='{"platformName":"linux"}' \
npx bddr run --project grid
```

Set `SELENIUM_REMOTE_HEADERS` if the Grid requires authentication headers. These environment variables apply to the
whole Playwright process. Use a separate command for local browser launches or for a different Playwright Grid
configuration. `SELENIUM_REMOTE_URL` can also affect Selenium's default Builder configuration in the same process.

## Cloud runs

The [cloud provider walkthrough](../website/docs/remote-browsers.html#cloud-provider-examples) gives you a shared
SauceDemo feature and TypeScript step, plus one complete config for each Playwright provider.

| Provider | Playwright endpoint | Capability query field | Environment variables |
| --- | --- | --- | --- |
| [BrowserStack](https://www.browserstack.com/docs/automate/playwright/playwright-capabilities) | `wss://cdp.browserstack.com/playwright` | `caps` | `BROWSERSTACK_USERNAME`, `BROWSERSTACK_ACCESS_KEY` |
| [LambdaTest (TestMu AI)](https://www.testmuai.com/support/docs/playwright-testing/) | `wss://cdp.lambdatest.com/playwright` | `capabilities` | `LT_USERNAME`, `LT_ACCESS_KEY` |

Each config passes the URL through `connect.wsEndpoint` and runs one scenario. Set the credentials for your selected
provider and run `npx bddr run --config bddr.browserstack.config.ts` or `npx bddr run --config bddr.lambdatest.config.ts`.
For BrowserStack, pick a Playwright client from the [supported versions table](https://www.browserstack.com/docs/automate/playwright/browsers-and-os).

- Set the app URL to an address the remote browser can reach, or configure the provider's tunnel for private applications.
  A remote browser resolves `localhost` on the remote machine. A Playwright `request` fixture still sends requests from the runner.
- Playwright connects one browser per project per worker process. Selenium normally starts one session per scenario attempt.
  Set `workers` to fit the provider's session quota.
- Keep credentials in CI secrets or environment variables. Project `use` values are included in `bddr plan --plan-format json`.
  Review plan output and browser diagnostics before sharing them when they can contain authenticated endpoints or headers.
- Cloud features such as recording, device inventory and dashboard status depend on the provider and the protocol it exposes.

See the [feature verification report](FEATURE-VERIFICATION.md#remote-browser-verification) for the tested transports.
