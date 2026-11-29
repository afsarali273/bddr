# Releasing

The seven packages (`@bddr/core`, `runtime`, `reporters`, `cli`, `playwright`, `selenium`, `axios`) share one version.
The bare `bddr` package is private (npm rejects the name).

1. Update `CHANGELOG.md` and the version in all seven `package.json` files, the `@bddr/*` dependency pins in
   `packages/cli`, and `BDDR_VERSION` in `packages/core/src/index.ts`. Run `npm install` to refresh `package-lock.json`.
2. `npm run verify` must pass; run `node feature-check/run.mjs --skip-browsers --skip-network`.
3. Commit, then either:
   - **CI (preferred):** `git tag vX.Y.Z && git push origin vX.Y.Z`. `release.yml` publishes with npm Trusted Publishing
     (no token) and checks that the tag matches the core version.
   - **From your machine:** `npm login` (or export `NPM_TOKEN` in the shell), run `scripts/publish-all.sh --dry-run`, then
     `scripts/publish-all.sh`. It publishes dependencies first and skips versions already on npm.
4. Check `npm view @bddr/cli version`, then install in an empty folder and run `npx bddr --version`.
5. Examples depend on `^X.Y.0`, so patch releases need no change. For a minor release run `sed -i 's/"\(@bddr\/[a-z]*\)": "^0.2.0"/"\1": "^0.3.0"/' examples/*/package.json` (adjust the versions), regenerate the two showcase lockfiles with `npm install --package-lock-only`, and bump them after the release.
