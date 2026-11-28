# Playwright example (offline)

A complete bddr project for [`@bddr/playwright`](../../plugins/playwright) that needs no internet: a local HTTP
server is a worker fixture (`support/server.ts`).

- `features/login.feature`: UI login scenarios in a serial group, with a page object (`pages/login.page.ts`).
- `features/journey.feature`: `@serial @reuseContext`, one browser session for the whole feature.
- `features/api.feature`: API scenarios with Playwright's `request` fixture; no browser is launched.

```bash
cd examples/playwright-offline
npm install
npx playwright install chromium   # once
npx bddr                          # or: --pool process -w 2, -D headed=true, --tags @api
```

For the same project on several browsers in one run, see [`../playwright-projects`](../playwright-projects).
