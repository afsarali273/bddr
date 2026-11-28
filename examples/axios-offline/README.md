# axios example (offline)

API tests with [`@bddr/axios`](../../plugins/axios) against a local products API (a worker fixture in
`support/server.ts`): list, create/read/delete, validation errors, 404s and token handling. No browser.

```bash
cd examples/axios-offline
npm install
npx bddr        # or: --pool process -w 3, -D token=wrong
```
