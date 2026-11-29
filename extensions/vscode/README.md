# bddr for VS Code

The complete guide with installation, examples, annotated screenshots and troubleshooting is in [website/docs/vscode.html](../../website/docs/vscode.html).

Write a Gherkin feature, jump from a step to its glue, and run the scenario or the entire bddr suite from VS Code. This preview supports the TypeScript runner.

## Try the offline demo

1. From the bddr repository root, run `npm install` and `npm run build`.
2. Open `extensions/vscode` as a folder in VS Code 1.100 or newer and press **F5**. The launch configuration opens a development window on `examples/basic`.
3. Open `features/checkout.feature`. On `When they pay 7.50`, press **F12**. VS Code opens the registered `@When` in `steps/checkout.steps.ts`; the runner resolves the custom `{money}` parameter.
4. Right-click that step and choose **Run Scenario at Cursor**. The task terminal shows one scenario, including its setup steps. Choose **bddr: Run Suite** from the Command Palette to run the complete configuration.
5. Set a breakpoint on `this.wallet.pay(cents)` in the glue, then return to the step and choose **Debug Scenario at Cursor**. Use VS Code to inspect variables and continue. The launch uses bddr's interactive `--debug` mode in an integrated terminal, including its failure prompt.

Publishing to the Visual Studio Code Marketplace is planned. A publication date has yet to be announced.

For a local install, choose **Extensions: Install from VSIX…** and select the packaged preview. To build your own package, run `npx @vscode/vsce package --no-dependencies` in this directory after building the repository. Open your bddr project in a trusted workspace with Node available on PATH. Navigation and run-at-cursor require the CLI build from this change. When trying the extension in a project with an older installed CLI, set the folder setting `bddr.cliPath` to the absolute path of this checkout's built `packages/cli/dist/bin.js`.

## Author a feature

- Type `@` on a tag line for orchestration, data, retry and plugin tags. Tags already written in the active feature also appear. At the end of a step, suggestions change to inline modifiers such as `@repeat:3` and `@concurrency:2`. Hover over a tag for its meaning.
- Type `Given `, `When ` or `Then ` and press **Ctrl+Space** for registered Cucumber Expression suggestions. Tab through parameter placeholders, including custom types. The detail shows the registration file and any tag restriction. Replace sample values with values accepted by the definition.
- Use **Go to Definition** on saved or unsaved features. Resolution supports regexes, decorators, scoped glue, custom parameters, Background steps and expanded examples. VS Code offers all matched locations when more than one applies.
- Choose **bddr: Refresh Step Catalogue** after changing support code outside the workspace. Saves inside the workspace refresh it automatically. Catalogue load errors from completion appear under **Output → bddr**.

## Choose what runs

| Action | Selection |
| --- | --- |
| Run Suite / Debug Suite | The active configuration, including its projects, dependencies and groups |
| Run Feature | The current feature and any dependencies bddr pulls in |
| Run Scenario at Cursor / Debug Scenario at Cursor | The owner of the step, scenario header or example row |
| Run from a shared Background step or outline header | Choose a source row or scenario from the picker |

The editor sends one CLI invocation per selection. bddr owns parallelism, retries and dependency ordering. An external data file can generate several scenarios on the same Gherkin source line. Selecting that line runs all those rows. Run and debug commands save the active workspace document first. Save any other edited glue or config files you want the run to pick up.

Open the **Testing** sidebar and expand a config, project and feature to run an individual example row. The runner adds dependencies and streams attempt results, durations, attachment paths and skip reasons into test output. Use the stop button to cancel an active run.

![Testing sidebar with checkout examples passing](media/test-explorer.png)

**bddr: Configure Runs** opens named configurations. Enter one or more comma-separated project names or globs, a tag expression and a worker count. **Preview plan** shows the effective groups, project order and dependencies before execution. **Save and activate** applies the selection to subsequent runs in this config.

![Named configuration and execution plan](media/run-configuration.png)

Choose **Debug Scenario at Cursor** to pause inside glue and inspect variables.

![Debugger paused inside the checkout step](media/glue-breakpoint.png)

The extension searches the active file's directory and its parents up to the workspace folder for a bddr config. Set `bddr.config` to choose another file. Each workspace folder can have its own settings.

## Verify the extension

Build the repository, then run `npm run test:host --workspace bddr-vscode` from its root. The smoke test starts an isolated VS Code installation profile and copies the offline demo into a temporary project. Set `VSCODE_EXECUTABLE` to your VS Code binary if `code` is unavailable on PATH.

Set `BDDR_SCREENSHOTS` to an absolute output directory to capture the three views and exercise the configuration webview during the host test.

## Language support

The language server reads unsaved feature text over stdin, including Markdown Gherkin in `.feature.md`. Step completion follows the Gherkin dialect. Type `@dependsOn:` or `@requires:` for targets from the project plan. Undefined steps have quick fixes for copying glue or creating a TypeScript step file. Runs use saved files.

For a future native port, set **bddr.runtime** to **java** or **python**, and **bddr.command** to its executable and arguments. For Python, supply the port interpreter and module in the command array and the corresponding interpreter and module in **bddr.debugLaunch**. For Java, supply the JVM command and classpath and set **mainClass** and **classPaths** in **bddr.debugLaunch**. Each port must implement the catalogue, bindings, validation, plan, exact scenario selection and NDJSON event contract. End-to-end native verification awaits those runners.

## Cucumber extension compatibility

Use **bddr: Use bddr Gherkin in This Workspace** when another extension reports defined bddr steps as undefined. This sets the workspace's `files.associations` to `gherkin` for feature files in the selected folder and switches already open features to **bddr Gherkin**. The Cucumber extension can remain installed for other projects.

bddr resolves definitions through the runner registry, including decorators, custom parameter types, scoped definitions, expanded example rows and inline step modifiers. The language server supplies diagnostics and quick fixes. Syntax highlighting uses Cucumber's published Gherkin dialects. General Gherkin editing features can be expanded independently as needed.

## Feature colors and navigation

bddr uses teal headings, blue titles, lavender step keywords, green tags, yellow outline parameters and pink quoted values in dark themes. Light themes use darker versions of the same palette. These rules apply to bddr Gherkin scopes. Themes with Dark or Light in their names receive the palette defaults; other themes use their normal TextMate colors. You can override the colors in VS Code's editor.tokenColorCustomizations.

Ctrl-hover on Windows/Linux or Command-hover on macOS highlights the complete matched step. Inline retry and repeat tags keep their own hover help. Click to open glue, or press F12. Outline navigation uses the original placeholder text for its highlight range.

Feature files in bddr Gherkin mode have a teal document/check icon in the Explorer and editor tabs. VS Code uses the contributed icon as a fallback. A file icon theme that explicitly maps Gherkin or .feature files can supply its own icon.
