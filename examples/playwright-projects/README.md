# Playwright projects example (offline)

The [offline Playwright example](../playwright-offline) on several configurations in **one run**, with
[projects](https://afsarali273.github.io/bddr/docs/projects.html):

| Project | Runs | Settings |
| --- | --- | --- |
| `setup` | `@setup` (health check) | runs first |
| `api` | `@api` | no browser |
| `chromium` | `@ui` | Chromium, 1280x800, en-GB |
| `firefox` | `@ui` | Firefox, 1280x800, en-GB |
| `mobile` | `@ui` | Pixel 7 (Chromium), de-DE |

Every `@ui` scenario therefore runs three times, as `<id>@chromium`, `<id>@firefox` and `<id>@mobile`, each with its
own browser, context, groups and feature session. `features/layout.feature` passes on all three because each project
brings its own viewport and locale.

This example uses the bddr packages from this repository (projects are not on npm yet), so build them first:

```bash
# from the repository root
npm install && npm run build
(cd plugins/playwright && npm install && npm run build)

cd examples/playwright-projects
npm install
npx playwright install chromium firefox   # once
npx bddr                   # every project; report in reports/report.html (Projects card, project filter)
npx bddr --project firefox # firefox, plus setup
npx bddr plan              # what each project runs
npx bddr --matrix browser=chromium,webkit   # projects from params instead of the config list
```

After bddr 0.2.0 is on npm, the `file:` dependencies in `package.json` can become `^0.2.0`.
