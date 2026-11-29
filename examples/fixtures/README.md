# Fixture examples

This example uses files and in-memory state. You do not need a browser or an external service.

- `cartScratchDir` gives each worker process a temporary directory. Each attempt gets its own `cartFile` inside it.
- The cart's retry deliberately fails the first attempt. The failure report contains the failed cart's JSON, and the
  next attempt starts with an empty cart.
- `checkoutDraft` shares a draft across a `@serial` feature and attaches a snapshot after each scenario that uses it.

From the repository root:

```bash
npm install
npm run build
node packages/cli/dist/bin.js run --config examples/fixtures/bddr.config.ts
node packages/cli/dist/bin.js run --config examples/fixtures/bddr.config.ts --pool process
```

Open `examples/fixtures/reports/report.html` to inspect attempts and attachments. The example passes with one flaky
scenario by design. For browser and HTTP request fixtures, see [playwright-offline](../playwright-offline/README.md).
