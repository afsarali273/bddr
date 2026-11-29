import type { Plan } from './types.js';

/** Plain-text plan: groups, then every node with its waits. */
export function renderPlanText(plan: Plan): string {
  const out: string[] = [`Plan: ${plan.nodes.length} scenario(s), ${plan.groups.size} group(s), workers=${plan.workers}`];
  if (plan.projectMode) out.push(`  project mode: ${plan.projectMode}${plan.projectOrder?.length ? ` (${plan.projectOrder.join(' -> ')})` : ''}`);
  for (const p of plan.projects ?? []) {
    const count = plan.nodes.filter((n) => n.project === p.name).length;
    const params = Object.entries(p.params).map(([k, v]) => `${k}=${v}`).join(' ');
    out.push(
      `  project ${p.name}: ${count} scenario(s)${p.dependsOn.length ? `, after ${p.dependsOn.join(', ')}` : ''}` +
        `${Object.keys(p.use).length ? `, use ${Object.keys(p.use).join(', ')}` : ''}${params ? `, params ${params}` : ''}`,
    );
  }
  for (const g of plan.groups.values()) {
    out.push(
      `  group ${g.name}${g.implicit ? ' (ungrouped scenarios)' : ''}: ${g.mode}${g.workers ? ` x${g.workers}` : ''}, ${g.members.length} member(s)` +
        `${g.dependsOn.length ? `, after ${g.dependsOn.join(', ')}${g.onDependencyFailure === 'run' ? ' (soft)' : ''}` : ''}` +
        `${g.locks.length ? `, locks ${g.locks.join(', ')}` : ''}${g.priority ? `, priority ${g.priority}` : ''}` +
        `${g.retry ? `, retry ${g.retry} (${g.retryMembers})` : ''}${g.timeoutMs ? `, timeout ${g.timeoutMs}ms` : ''}`,
    );
  }
  out.push('');
  for (const n of plan.nodes) {
    const flags = [
      n.groups.length ? `[${n.groups.join(',')}]` : '',
      n.priority ? `p${n.priority}` : '',
      n.exclusive ? 'exclusive' : '',
      n.locks.length ? `locks:${n.locks.join(',')}` : '',
      n.pulledInBy ? '(dependency)' : '',
      n.retry ? `retry:${n.retry}` : '',
      n.quarantined ? 'quarantined' : '',
    ].filter(Boolean);
    out.push(`  ${n.id}${flags.length ? `  ${flags.join(' ')}` : ''}`);
    const projectDeps = new Map<string, number>();
    for (const d of n.deps) if (d.via.startsWith('project:')) projectDeps.set(d.via.slice(8), (projectDeps.get(d.via.slice(8)) ?? 0) + 1);
    for (const [p, c] of projectDeps) out.push(`      <- project ${p} (${c} scenario(s))`);
    for (const d of n.deps) if (!d.via.startsWith('project:')) out.push(`      <- ${d.target}${d.via.startsWith('serial:') ? ` (${d.via.slice(7)} runs in file order)` : d.soft ? ' (soft)' : ''}`);
  }
  if (plan.errors.length) {
    out.push('', 'Errors:');
    for (const e of plan.errors) out.push(`  ${e.uri ? `${e.uri}:${e.line} ` : ''}${e.message}`);
  }
  return out.join('\n') + '\n';
}

const mid = (i: number) => `n${i}`;
const label = (s: string) => s.replace(/"/g, "'");

/** Mermaid flowchart: one subgraph per group, edges = dependencies (dashed = soft). Paste into any Markdown viewer. */
export function renderPlanMermaid(plan: Plan): string {
  const idx = new Map(plan.nodes.map((n, i) => [n.id, mid(i)]));
  const out = ['flowchart LR'];
  if (plan.projectMode) out.push(`  %% project mode: ${plan.projectMode}${plan.projectOrder?.length ? ` (${plan.projectOrder.join(' -> ')})` : ''}`);
  const inGroup = new Set<string>();
  for (const g of plan.groups.values()) {
    if (!g.members.length) continue;
    out.push(`  subgraph ${label(g.name).replace(/\W/g, '_')}["${label(g.name)} (${g.mode})"]`);
    for (const m of g.members) {
      if (inGroup.has(m)) continue; // a node can only sit in one subgraph
      inGroup.add(m);
      const n = plan.byId.get(m)!;
      out.push(`    ${idx.get(m)}["${label(n.scenario.name)}${n.project ? ` [${n.project}]` : ''}"]`);
    }
    out.push('  end');
  }
  for (const n of plan.nodes) if (!inGroup.has(n.id)) out.push(`  ${idx.get(n.id)}["${label(n.scenario.name)}${n.project ? ` [${n.project}]` : ''}"]`);
  for (const n of plan.nodes) {
    for (const d of n.deps) {
      if (d.via.startsWith('project:')) continue; // drawn once per project pair below
      out.push(`  ${idx.get(d.target)} ${d.soft ? '-.->' : '-->'} ${idx.get(n.id)}`);
    }
  }
  for (const p of plan.projects ?? []) {
    for (const d of p.dependsOn) out.push(`  %% project ${p.name} runs after project ${d}`);
  }
  return out.join('\n') + '\n';
}

/** JSON-friendly view (no ScenarioInstance objects). */
export function planToJSON(plan: Plan) {
  return {
    workers: plan.workers,
    ...(plan.projects ? { projects: plan.projects } : {}),
    ...(plan.projectMode ? { projectMode: plan.projectMode } : {}),
    ...(plan.projectOrder ? { projectOrder: plan.projectOrder } : {}),
    groups: [...plan.groups.values()],
    nodes: plan.nodes.map((n) => ({
      id: n.id,
      name: n.scenario.name,
      baseId: n.scenario.baseId ?? n.scenario.id,
      featureName: n.scenario.feature.name,
      ...(n.scenario.example ? { example: { index: n.scenario.example.index, sourceRow: n.scenario.example.sourceRow } } : {}),
      uri: n.scenario.uri,
      line: n.scenario.line,
      declarationLine: n.scenario.declarationLine ?? n.scenario.line,
      featureLine: n.scenario.feature.line,
      groups: n.groups,
      deps: n.deps,
      locks: n.locks,
      priority: n.priority,
      exclusive: n.exclusive,
      ...(n.pulledInBy ? { pulledInBy: n.pulledInBy } : {}),
      ...(n.project ? { project: n.project } : {}),
    })),
    errors: plan.errors,
  };
}
