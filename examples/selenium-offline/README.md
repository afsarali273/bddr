# Selenium example (offline)

A complete bddr project for [`@bddr/selenium`](../../plugins/selenium) that needs no internet: a local HTTP server is
a worker fixture (`support/server.ts`).

- `features/login.feature`: login scenarios with a page object (`pages/login.page.ts`).
- `features/journey.feature`: `@serial @reuseSession`, one browser session for the whole feature.

```bash
cd examples/selenium-offline
npm install
npx bddr        # or: -D browser=firefox, -D headed=true, -D server=http://grid:4444, --pool process -w 2
```

Selenium Manager downloads the matching driver on first use. For several browsers in one run, see
[`../selenium-projects`](../selenium-projects).
