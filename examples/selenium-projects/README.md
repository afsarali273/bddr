# Selenium projects example (offline)

The [offline Selenium example](../selenium-offline) on several browsers in **one run**, with
[projects](https://afsarali273.github.io/bddr/docs/projects.html):

| Project | Runs | Settings |
| --- | --- | --- |
| `setup` | `@setup` (health check) | runs first, no browser |
| `chrome` | `@ui` | Chrome, 1280x800 |
| `firefox` | `@ui` | Firefox, 1280x800 |
| `chrome-narrow` | `@ui` | Chrome, 480x900 window |

Every `@ui` scenario runs three times (`<id>@chrome`, `<id>@firefox`, `<id>@chrome-narrow`), each with its own
browser sessions. The `@serial @reuseSession` journey keeps one session per project. `features/layout.feature` passes
on all three because each project brings its own window size.

This example uses the bddr packages from this repository (projects are not on npm yet), so build them first:

```bash
# from the repository root
npm install && npm run build
(cd plugins/selenium && npm install && npm run build)

cd examples/selenium-projects
npm install
npx bddr                    # every project; Selenium Manager fetches the drivers on first use
npx bddr --project firefox  # firefox, plus setup
npx bddr plan               # what each project runs
npx bddr -D server=http://localhost:4444   # the same projects on a Selenium Grid
```

After bddr 0.2.0 is on npm, the `file:` dependencies in `package.json` can become `^0.2.0`.
