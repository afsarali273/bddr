/** Markdown report for the feature check. */
import { FINDINGS } from './findings.mjs';

const COVERAGE = [
  ['Specs: Gherkin, Rules, Background, outlines, data tables, doc strings, i18n, Markdown specs', 'A1, A2, A3'],
  ['Stable ids, key/value tags, tag expressions, selection by path/folder/glob/line/name/id', 'A4, A5, E3'],
  ['Step definitions: Cucumber expressions, regex, parameter types, scoped steps, ambiguity, undefined + snippets, --dry-run', 'A6, A7, A8, A9'],
  ['Class steps with dependency injection, step options (retry, timeoutMs)', 'B6, B7'],
  ['Hooks at every level, order, failure semantics, hooks with worker processes', 'B1, B2, B3'],
  ['Context: scoped stores, params, -D, ctx.export / ctx.from', 'B4, B5'],
  ['Fixtures: scenario, feature, worker scope', 'B6, I1, J2, J4'],
  ['Soft assertions, logging levels, attachments, images', 'B8, B9'],
  ['Data-driven: CSV, TSV, JSON, YAML, XLSX, filters, @dataField, profile data folders, data errors', 'C1, C2, C3, C4'],
  ['Parallel execution, inline pool and worker processes', 'D1, D10, B2'],
  ['Groups: serial, parallel with a cap, dependsOn, match; locks; @exclusive; @serial features; @priority', 'D2–D9'],
  ['Dependencies: hard, soft, group, @requires, pull-in, --no-deps, plan errors', 'E1, E2, E3, E4'],
  ['`bddr plan`: text, JSON, Mermaid, --explain', 'E5'],
  ['Step @repeat / @retry / @delay / @backoff / @concurrency, @stepRetry', 'F1, F2, F3'],
  ['Scenario retry, flaky detection, --fail-on-flaky, retry.on, retry analyzer, group retry, quarantine', 'F4–F8, F13'],
  ['--retry, --rerun-failed, `bddr report` merge', 'F9'],
  ['Worker crash isolation, --worker-crash-retry', 'F10'],
  ['Time budgets: step, scenario, scenarioTimeout, group, run; Ctrl+C cancellation', 'F11, F12'],
  ['Reporters: console, HTML, JUnit, Cucumber JSON, Cucumber Messages, NDJSON', 'G1, G2'],
  ['Run history, flakiness score, `bddr history`', 'G3'],
  ['Living documentation (`bddr docs`)', 'G4'],
  ['Config: profiles, --set, JSON config; list, steps catalogue, validate, exit codes', 'H1, H2, H3, H4'],
  ['CI sharding (--shard) and merging shards', 'H5'],
  ['Debugger (--debug) and watch mode (--watch)', 'H6, H7'],
  ['Projects: config projects, --project, --matrix, --set projects.x, -D precedence, rerun', 'I1, I2, I3'],
  ['Plugins live: axios, Playwright (Chromium, Firefox, mobile), Selenium (Chrome, Firefox), projects, public-site showcases', 'J1–J7'],
  ['Unit, conformance and end-to-end suites; plugin suites', 'K1, K2'],
];

const icon = (s) => (s === 'passed' ? '✅' : s === 'failed' ? '❌' : '⏭️');
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;
const esc = (s) => String(s).replace(/\|/g, '\\|');

export function writeReport(results, env) {
  const passed = results.filter((r) => r.status === 'passed').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  const skipped = results.filter((r) => r.status === 'skipped').length;
  const scenarios = results.reduce((a, r) => a + r.scenarios, 0);
  const steps = results.reduce((a, r) => a + r.steps, 0);
  const runs = results.reduce((a, r) => a + r.runs, 0);
  const byArea = new Map();
  for (const r of results) byArea.set(r.def.area, [...(byArea.get(r.def.area) ?? []), r]);

  const out = [];
  out.push('# bddr feature test report', '');
  out.push(
    `**Result: ${failed ? `❌ ${failed} of ${results.length} checks failed` : `✅ all ${passed} checks passed`}${skipped ? ` (${skipped} skipped)` : ''}** · ` +
      `${runs} real CLI runs · ${scenarios.toLocaleString('en')} scenarios and ${steps.toLocaleString('en')} steps executed · ${secs(env.durationMs)}`,
    '',
  );
  out.push(
    'Every check drives the real `bddr` command against a real project and then verifies what actually happened: exit codes, scenario',
    'statuses, the NDJSON event stream (including timestamps, so concurrency rules are measured, not assumed), report files, and',
    'browser behaviour. Nothing is mocked. Regenerate with `node feature-check/run.mjs` (see `feature-check/README.md`).',
    '',
  );
  if (env.partial) out.push('> This is a partial run (filters or skips were used).', '');
  out.push('| | |', '| --- | --- |');
  out.push(`| Date | ${env.date.replace('T', ' ').slice(0, 19)} UTC |`, `| Commit | \`${env.commit}\` |`, `| Node | ${env.node} |`, `| Machine | ${env.os} |`);
  if (env.browsers) out.push(`| Browsers | ${env.browsers} |`);
  out.push('');

  out.push('## Summary by area', '', '| Area | Checks | Passed | Failed | Skipped | Scenarios run | Time |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const [area, rs] of byArea) {
    const n = (s) => rs.filter((r) => r.status === s).length;
    out.push(`| ${area} | ${rs.length} | ${n('passed')} | ${n('failed')} | ${n('skipped')} | ${rs.reduce((a, r) => a + r.scenarios, 0).toLocaleString('en')} | ${secs(rs.reduce((a, r) => a + r.ms, 0))} |`);
  }
  out.push(`| **Total** | **${results.length}** | **${passed}** | **${failed}** | **${skipped}** | **${scenarios.toLocaleString('en')}** | **${secs(env.durationMs)}** |`, '');

  out.push('## Feature coverage', '', 'Every item of the feature inventory in `docs/STATUS.md`, and the checks that exercise it live.', '');
  out.push('| Feature | Checks | Result |', '| --- | --- | --- |');
  const statusOf = (ids) => {
    // "A1, A2", "D2–D9", "F4–F8, F13"
    const list = ids.split(/,\s*/).flatMap((x) => {
      const m = /^([A-Z])(\d+)–[A-Z]?(\d+)$/.exec(x);
      return m ? Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => `${m[1]}${Number(m[2]) + i}`) : [x];
    });
    const rs = results.filter((r) => list.includes(r.def.id));
    if (!rs.length) return '—';
    if (rs.some((r) => r.status === 'failed')) return '❌';
    if (rs.every((r) => r.status === 'skipped')) return '⏭️';
    return '✅';
  };
  for (const [f, ids] of COVERAGE) out.push(`| ${f} | ${ids} | ${statusOf(ids)} |`);
  out.push('');

  out.push('## Findings from this round', '', '| # | Finding | Status |', '| --- | --- | --- |');
  FINDINGS.forEach((f, i) => out.push(`| ${i + 1} | ${esc(f.text)} | ${f.status} |`));
  out.push('');

  out.push('## Checks in detail', '');
  for (const [area, rs] of byArea) {
    out.push(`### ${area}`, '');
    for (const r of rs) {
      out.push(`#### ${icon(r.status)} ${r.def.id} · ${r.def.feature} (${secs(r.ms)})`, '');
      if (r.status === 'skipped') out.push(`Skipped: ${r.error}`, '');
      if (r.commands.length) {
        out.push('<details><summary>Commands</summary>', '', '| Command | In | Exit | Result | Time |', '| --- | --- | ---: | --- | ---: |');
        for (const cmd of r.commands) {
          const s = cmd.summary;
          const res = s ? `${s.scenarios.passed}/${s.scenarios.total} passed${s.scenarios.failed ? `, ${s.scenarios.failed} failed` : ''}${s.scenarios.skipped ? `, ${s.scenarios.skipped} skipped` : ''}` : '';
          out.push(`| \`${esc(cmd.cmd)}\` | ${esc(cmd.cwd)} | ${cmd.code ?? '—'} | ${res} | ${cmd.ms ? secs(cmd.ms) : ''} |`);
        }
        out.push('', '</details>', '');
      }
      if (r.evidence.length) out.push(...r.evidence.map((e) => `- ${e}`), '');
      if (r.status === 'failed') out.push('```', r.error, '```', '');
    }
  }
  return out.join('\n');
}
