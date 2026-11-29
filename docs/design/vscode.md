# bddr for VS Code

## First release

A developer opens a bddr project, writes a feature, follows a step to its registered definition, and runs or debugs the owning scenario from the same line. A suite run invokes bddr once with the chosen configuration so its scheduler controls projects, groups, dependencies, retries and locks.

| Milestone | Deliverable | Acceptance |
| --- | --- | --- |
| 1. Author and navigate | Contextual tag help for scenario and inline step tags, project tags, step suggestions, and Go to Definition. | Resolve Cucumber Expressions, regex, custom parameter types and tag-scoped definitions using the runtime. Offer every matching location for ambiguous steps. |
| 2. Run and debug | Run the configured suite, feature or scenario at the cursor. Pick the owning example for an outline or a shared Background step. Configure profile, project, tag expression and workers in a native VS Code input flow. Launch the Node debugger for TypeScript glue. | One invocation per selection; respect the active workspace folder, preserve CLI arguments and keep normal suite scheduling. Support breakpoints in glue. |
| 3. Rich test workflow | Native Test Explorer tree for projects, features, scenarios and example rows. Stream NDJSON into test results, cancellation, durations, retry attempts, attachments and dependency-skip reasons. Offer saved, named configurations with plan preview and repeatable project selection. | Reconcile editor results with the CLI for parallel projects, serial groups, filtered runs, flaky cases and cancellation. |
| 4. Language tooling | Extract shared editor services behind LSP, support unsaved document overlays, localized step completion, Markdown specs, diagnostics from validate, quick fixes and dependency-target completion. | Compare diagnostics and selections with the runner; exercise edits, invalid documents and multi-root workspaces. |
| 5. Java and Python | Add native launch adapters when each port exposes the catalogue and binding protocol. Use Java debugger launch/attach and Python debugpy configurations with the user's project and interpreter. | Run the same editor contract fixtures for expression, regex, scoped glue, outline, ambiguous and undefined steps across all three ports. Debug and cancel each port in an extension-host test before advertising support. |

## Preview status

The 0.2.0 extension includes Test Explorer, named configurations, plan preview and LSP authoring on unsaved and localized features and Markdown Gherkin. The macOS host exercises two workspace folders, two simultaneous projects, retries, dependency skips, cancellation and a TypeScript breakpoint. The [guide](../../extensions/vscode/README.md) includes screenshots. Java and Python have configurable launch adapters. Their actual runner integrations and Windows/Linux host verification remain pending.

## Runtime boundary

The editor reads the versioned step catalogue from ADR-028. A file-specific query, `bddr steps --json --bindings <file>`, adds scenario names, CLI-selectable source lines, effective tags, and the registered definition IDs for each compiled step line. Paths are relative to the bddr config directory and lines are one-based. The CLI performs outline expansion and scoped matching using the same registry as validation. It never calls step bodies or parameter transformers for this query.

Each adapter owns executable discovery, argument construction, working directory and debugger launch. Keep runtime-specific paths and debugger settings out of providers. The first adapter launches the project's Node CLI. Future ports can return their own source locations in the same envelope and own their debugger configuration. Unsupported schema versions should produce an actionable error.

## Verification and release

Start with an offline example and a real extension development host. Test a scenario run from a step, suite execution, glue navigation and tag completion. Before marketplace release, verify packaged installation on Windows, macOS and Linux, workspace trust, cancellation and breakpoint hits. Test Explorer will use VS Code's run/debug profiles and TestRun events. [Testing API](https://code.visualstudio.com/api/extension-guides/testing) · [Workspace Trust](https://code.visualstudio.com/api/extension-guides/workspace-trust)
