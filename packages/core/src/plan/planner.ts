import type { ScenarioInstance } from '../model.js';
import { compileTagExpression } from '../tags.js';
import { parseDuration } from '../step-tags.js';
import type { GroupConfig, Plan, PlanDependency, PlanError, PlanGroup, PlanNode, PlanOptions, PlanProject } from './types.js';

interface RawDep {
  ref: string;
  soft: boolean;
  group?: string;
  /** `@requires:<file>`: every scenario of that feature file. */
  file?: string;
}

/** `@requires:<file.feature>[:soft]` */
function parseRequires(value: string): RawDep {
  const soft = value.endsWith(':soft');
  const file = soft ? value.slice(0, -5) : value.endsWith(':hard') ? value.slice(0, -5) : value;
  return { ref: `requires:${file}`, soft, file };
}

/** Collapse `.` and `..` in a forward-slash path. */
function normalizePath(p: string): string {
  const out: string[] = [];
  for (const part of p.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function parseDependsOn(value: string): RawDep {
  let v = value;
  let soft = false;
  if (v.endsWith(':soft')) {
    soft = true;
    v = v.slice(0, -5);
  } else if (v.endsWith(':hard')) v = v.slice(0, -5);
  if (v.startsWith('group:')) return { ref: value, soft, group: v.slice(6) };
  return { ref: v, soft };
}

/** Keep features together in first-appearance order; keep file order inside a feature. */
function baseOrder(scenarios: readonly ScenarioInstance[]): ScenarioInstance[] {
  const byUri = new Map<string, ScenarioInstance[]>();
  for (const s of scenarios) {
    const l = byUri.get(s.uri);
    if (l) l.push(s);
    else byUri.set(s.uri, [s]);
  }
  return [...byUri.values()].flat();
}

/**
 * Build and validate the execution plan.
 * @param all      every parsed scenario (needed to resolve dependency targets and pull them in)
 * @param selected the user's selection (tags, names, lines); dependencies are added when withDeps
 *
 * With `options.projects`, every selected scenario is copied once per project that selects it (see buildProjectsPlan).
 */
export function buildPlan(all: readonly ScenarioInstance[], selected: readonly ScenarioInstance[], options: PlanOptions = {}): Plan {
  if (options.projects?.length) return buildProjectsPlan(all, selected, options);
  return buildBasePlan(all, selected, options);
}

function buildBasePlan(all: readonly ScenarioInstance[], selected: readonly ScenarioInstance[], options: PlanOptions = {}): Plan {
  const errors: PlanError[] = [];
  const err = (message: string, s?: ScenarioInstance) =>
    errors.push({ message, ...(s ? { scenarioId: s.id, uri: s.uri, line: s.line } : {}) });
  const configs = options.groups ?? {};
  const matchers = Object.entries(configs).flatMap(([name, g]) => {
    if (!g.match) return [];
    try {
      return [{ name, pred: compileTagExpression(g.match) }];
    } catch (e) {
      errors.push({ message: `groups.${name}.match: ${(e as Error).message}` });
      return [];
    }
  });

  // --- per-scenario facts from tags
  const info = new Map<
    ScenarioInstance,
    { groups: string[]; deps: RawDep[]; locks: string[]; priority?: number; exclusive: boolean; retry?: number; quarantined: boolean }
  >();
  const factsOf = (s: ScenarioInstance) => {
    let f = info.get(s);
    if (f) return f;
    const tagNames = s.tags.map((t) => t.name);
    const groups: string[] = [];
    const deps: RawDep[] = [];
    const locks: string[] = [];
    let priority: number | undefined;
    let exclusive = false;
    let retry: number | undefined;
    let quarantined = false;
    for (const t of s.tags) {
      if (t.key === 'retry') {
        const n = Number(t.value);
        if (!Number.isInteger(n) || n < 0) err(`@retry:${t.value ?? ''} on a scenario needs a whole number >= 0`, s);
        else retry = n;
        continue;
      }
      if (t.key === 'noRetry') {
        retry = 0;
        continue;
      }
      if (t.key === 'quarantine') {
        quarantined = true;
        continue;
      }
      if (t.key === 'group' && t.value) groups.push(t.value);
      else if (t.key === 'dependsOn' && t.value) deps.push(parseDependsOn(t.value));
      else if (t.key === 'requires' && t.value) deps.push(parseRequires(t.value));
      else if (t.key === 'lock' && t.value) locks.push(t.value);
      else if (t.key === 'priority' && t.value !== undefined) {
        const n = Number(t.value);
        if (Number.isFinite(n)) priority = n;
        else err(`@priority:${t.value} is not a number`, s);
      } else if (t.key === 'exclusive') exclusive = true;
    }
    for (const m of matchers) if (m.pred(tagNames)) groups.push(m.name);
    f = {
      groups: [...new Set(groups)],
      deps,
      locks: [...new Set(locks)],
      exclusive,
      quarantined,
      ...(priority !== undefined ? { priority } : {}),
      ...(retry !== undefined ? { retry } : {}),
    };
    info.set(s, f);
    return f;
  };

  // --- id index (exact ids and outline/data "families": `x` matches `x[...]`)
  const byId = new Map<string, ScenarioInstance>();
  const families = new Map<string, ScenarioInstance[]>();
  const owners = new Map<string, ScenarioInstance[]>();
  for (const s of all) {
    const same = owners.get(s.id);
    if (!same) owners.set(s.id, [s]);
    else if (!same.some((o) => o.uri === s.uri && o.line === s.line)) same.push(s);
    byId.set(s.id, s);
    const b = s.id.indexOf('[');
    if (b > 0) {
      const fam = s.id.slice(0, b);
      families.set(fam, [...(families.get(fam) ?? []), s]);
    }
  }
  // Ids are dependency targets and keys of results, so two scenarios must never share one.
  for (const [id, list] of owners) {
    if (list.length > 1) err(`Scenario id "${id}" is duplicated at ${list.map((s) => `${s.uri}:${s.line}`).join(', ')}`, list[1]);
  }
  const resolveRef = (ref: string): ScenarioInstance[] => {
    const exact = byId.get(ref);
    if (exact) return [exact];
    return families.get(ref) ?? [];
  };
  const groupMembersAll = (name: string) => all.filter((s) => factsOf(s).groups.includes(name));
  /**
   * Scenarios of the feature file a `@requires:<file>` names: exact path relative to the requiring file's folder, else
   * relative to the project root, else a unique path suffix (`@requires:login.feature` finds `features/auth/login.feature`).
   * An empty result means no file matched; `ambiguous` lists several files that matched equally well.
   */
  const fileMembers = (spec: string, from: ScenarioInstance): { members: ScenarioInstance[]; ambiguous?: string[] } => {
    const uris = [...new Set(all.map((s) => s.uri))];
    const dir = from.uri.includes('/') ? from.uri.slice(0, from.uri.lastIndexOf('/')) : '';
    const want = normalizePath(spec);
    const exact = [normalizePath(`${dir}/${spec}`), want].find((c) => uris.includes(c));
    let picked: string[] = exact ? [exact] : uris.filter((u) => u === want || u.endsWith(`/${want}`));
    if (picked.length > 1) return { members: [], ambiguous: picked };
    picked = picked.filter((u) => u !== from.uri);
    return { members: all.filter((s) => s.uri === picked[0]) };
  };

  // --- selection closure (withDeps)
  // Keyed by id (not object identity) so `selected` may come from a separate parse of the same files.
  const included = new Map<string, string[] | undefined>(); // value = pulledInBy
  const selectedNodes: ScenarioInstance[] = [];
  for (const sel of selected) {
    const s = byId.get(sel.id);
    if (!s) {
      errors.push({ message: `Selected scenario "${sel.id}" is not among all scenarios`, scenarioId: sel.id });
      continue;
    }
    included.set(s.id, undefined);
    selectedNodes.push(s);
  }
  if (options.withDeps ?? true) {
    const queue = [...selectedNodes];
    while (queue.length) {
      const s = queue.shift()!;
      const f = factsOf(s);
      const targets: ScenarioInstance[] = [];
      for (const d of f.deps) {
        if (d.soft) continue; // soft deps only order what is already selected
        targets.push(...(d.file !== undefined ? fileMembers(d.file, s).members : d.group ? groupMembersAll(d.group) : resolveRef(d.ref)));
      }
      for (const g of f.groups) {
        const cfg = configs[g];
        if (!cfg?.dependsOn || cfg.onDependencyFailure === 'run') continue;
        for (const dg of cfg.dependsOn) targets.push(...groupMembersAll(dg));
      }
      for (const t of targets) {
        if (t === s) continue;
        if (!included.has(t.id)) {
          included.set(t.id, [s.id]);
          queue.push(t);
        } else {
          const by = included.get(t.id);
          if (by && !by.includes(s.id)) by.push(s.id);
        }
      }
    }
  }

  // --- groups
  const groups = new Map<string, PlanGroup>();
  const groupTimeouts = new Map<string, number | undefined>();
  const DEFAULT = 'default';
  const useDefaultGroup = options.defaultMode !== undefined || DEFAULT in configs;
  const groupTimeout = (name: string, c: GroupConfig): number | undefined => {
    if (groupTimeouts.has(name)) return groupTimeouts.get(name);
    if (c.timeout === undefined) {
      groupTimeouts.set(name, undefined);
      return undefined;
    }
    try {
      const ms = typeof c.timeout === 'number' ? c.timeout : parseDuration(c.timeout);
      if (!Number.isFinite(ms) || ms <= 0) throw new Error('must be greater than 0');
      groupTimeouts.set(name, ms);
      return ms;
    } catch (e) {
      errors.push({ message: `groups.${name}.timeout: ${(e as Error).message}` });
      groupTimeouts.set(name, undefined);
      return undefined;
    }
  };
  const ensureGroup = (name: string): PlanGroup => {
    let g = groups.get(name);
    if (!g) {
      const c: GroupConfig = configs[name] ?? {};
      g = {
        name,
        mode: c.mode ?? (name === DEFAULT ? options.defaultMode : undefined) ?? 'parallel',
        dependsOn: [...(c.dependsOn ?? [])],
        onDependencyFailure: c.onDependencyFailure ?? 'skip',
        priority: c.priority ?? 0,
        locks: [...(c.locks ?? [])],
        members: [],
        retry: c.retry ?? 0,
        retryMembers: c.retryMembers ?? 'all',
        configured: name in configs,
        ...(groupTimeout(name, c) !== undefined ? { timeoutMs: groupTimeout(name, c) } : {}),
        ...(name === DEFAULT && !(name in configs) ? { implicit: true } : {}),
        ...(c.workers !== undefined ? { workers: c.workers } : {}),
      };
      groups.set(name, g);
    }
    return g;
  };
  for (const name of Object.keys(configs)) ensureGroup(name);
  for (const [name, c] of Object.entries(configs)) {
    for (const dg of c.dependsOn ?? []) if (!(dg in configs)) errors.push({ message: `groups.${name}.dependsOn: unknown group "${dg}"` });
    if (c.workers !== undefined && (!Number.isInteger(c.workers) || c.workers < 1)) {
      errors.push({ message: `groups.${name}.workers must be a positive integer` });
    }
    for (const k of ['retry', 'scenarioRetry'] as const) {
      const v = c[k];
      if (v !== undefined && (!Number.isInteger(v) || v < 0)) errors.push({ message: `groups.${name}.${k} must be a whole number >= 0` });
    }
  }

  // --- nodes
  const ordered = baseOrder(all.filter((s) => included.has(s.id)));
  const nodes: PlanNode[] = ordered.map((s, order) => {
    const f = factsOf(s);
    if (useDefaultGroup && !f.groups.length) f.groups = [DEFAULT];
    for (const g of f.groups) ensureGroup(g).members.push(s.id);
    const groupPriorities = f.groups.map((g) => configs[g]?.priority).filter((p): p is number => p !== undefined);
    const groupLocks = f.groups.flatMap((g) => configs[g]?.locks ?? []);
    const pulledInBy = included.get(s.id);
    const groupRetries = f.groups.map((g) => configs[g]?.scenarioRetry).filter((r): r is number => r !== undefined);
    const retry = f.retry ?? (groupRetries.length ? Math.max(...groupRetries) : undefined);
    return {
      quarantined: f.quarantined,
      ...(retry !== undefined ? { retry } : {}),
      id: s.id,
      scenario: s,
      groups: f.groups,
      deps: [],
      locks: [...new Set([...f.locks, ...groupLocks])],
      priority: f.priority ?? (groupPriorities.length ? Math.min(...groupPriorities) : 0),
      exclusive: f.exclusive || f.groups.some((g) => configs[g]?.mode === 'exclusive'),
      order,
      ...(pulledInBy ? { pulledInBy } : {}),
    };
  });
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // --- resolve dependencies to node ids
  for (const n of nodes) {
    const f = factsOf(n.scenario);
    const add = (target: string, soft: boolean, via: string) => {
      if (target === n.id) return;
      const existing = n.deps.find((d) => d.target === target);
      if (existing) existing.soft &&= soft; // hard wins
      else n.deps.push({ target, soft, via });
    };
    for (const d of f.deps) {
      if (d.file !== undefined) {
        const { members, ambiguous } = fileMembers(d.file, n.scenario);
        if (ambiguous) err(`@requires:${d.file}: matches several feature files (${ambiguous.join(', ')}); write more of the path`, n.scenario);
        else if (!members.length) err(`@requires:${d.file}: no feature file with this path (or it is this scenario's own file)`, n.scenario);
        for (const m of members) if (nodeById.has(m.id)) add(m.id, d.soft, `requires:${d.file}`);
        continue;
      }
      if (d.group) {
        if (!groups.has(d.group) && !all.some((s) => factsOf(s).groups.includes(d.group!))) {
          err(`@dependsOn:${d.ref}: unknown group "${d.group}"`, n.scenario);
          continue;
        }
        for (const m of groupMembersAll(d.group)) if (nodeById.has(m.id)) add(m.id, d.soft, `group:${d.group}`);
        continue;
      }
      const targets = resolveRef(d.ref);
      if (!targets.length) {
        err(`@dependsOn:${d.ref}: no scenario has this id (use @id:<name> on the target)`, n.scenario);
        continue;
      }
      for (const t of targets) if (nodeById.has(t.id)) add(t.id, d.soft, d.ref);
    }
    for (const g of n.groups) {
      const cfg = configs[g];
      for (const dg of cfg?.dependsOn ?? []) {
        for (const m of groupMembersAll(dg)) {
          if (nodeById.has(m.id) && !n.groups.includes(dg)) add(m.id, cfg!.onDependencyFailure === 'run', `group-config:${g}->${dg}`);
        }
      }
    }
  }

  // --- serial features / rules: each scenario waits for the previous one (soft: it runs whatever that one's result).
  // Added after selection, so running one scenario never pulls in the others; only selected ones are chained.
  const featureSerial = (s: ScenarioInstance): boolean => {
    const ft = s.feature.tags.map((t) => t.key);
    if (ft.includes('serial') && ft.includes('parallel')) err(`Feature "${s.feature.name}" has both @serial and @parallel`, s);
    if (ft.includes('serial')) return true;
    if (ft.includes('parallel')) return false;
    return options.featureMode === 'serial';
  };
  const ruleSerial = (s: ScenarioInstance): boolean => !!s.rule?.tags.some((t) => t.key === 'serial');
  const misplaced = new Set<string>();
  const chains = new Map<string, PlanNode[]>();
  for (const n of nodes) {
    const s = n.scenario;
    const own = s.tags.filter((t) => (t.key === 'serial' || t.key === 'parallel') && !s.feature.tags.some((f) => f.name === t.name) && !s.rule?.tags.some((r) => r.name === t.name));
    for (const t of own) {
      if (!misplaced.has(`${s.uri}:${t.name}`)) err(`${t.name} belongs on the Feature (or a Rule), not on a scenario`, s);
      misplaced.add(`${s.uri}:${t.name}`);
    }
    const kind = featureSerial(s) ? 'feature' : ruleSerial(s) ? 'rule' : undefined;
    if (!kind) continue;
    n.serial = kind;
    const key = kind === 'feature' ? `f:${s.uri}` : `r:${s.uri}:${s.rule!.id}`;
    chains.set(key, [...(chains.get(key) ?? []), n]);
  }
  for (const chain of chains.values()) {
    chain.sort((a, b) => a.order - b.order);
    for (let i = 1; i < chain.length; i++) {
      const n = chain[i]!;
      const prev = chain[i - 1]!;
      if (!n.deps.some((d) => d.target === prev.id)) n.deps.push({ target: prev.id, soft: true, via: `serial:${n.serial}` });
    }
  }

  // --- cycle detection (iterative DFS, reports one cycle path per strongly connected loop)
  const state = new Map<string, 0 | 1 | 2>();
  const reported = new Set<string>();
  for (const start of nodes) {
    if (state.get(start.id)) continue;
    const stack: Array<{ id: string; i: number }> = [{ id: start.id, i: 0 }];
    const path: string[] = [start.id];
    state.set(start.id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const deps = nodeById.get(top.id)!.deps;
      if (top.i < deps.length) {
        const next = deps[top.i++]!.target;
        const st = state.get(next) ?? 0;
        if (st === 0) {
          state.set(next, 1);
          stack.push({ id: next, i: 0 });
          path.push(next);
        } else if (st === 1) {
          const cycle = [...path.slice(path.indexOf(next)), next];
          const key = [...cycle].sort().join('|');
          if (!reported.has(key)) {
            reported.add(key);
            const serial = cycle.slice(1).some((id, i) => nodeById.get(cycle[i]!)!.deps.find((d) => d.target === id)?.via.startsWith('serial:'));
            err(
              `Dependency cycle: ${cycle.join(' -> ')}${serial ? ' (a @serial feature or rule runs in file order, so a scenario cannot depend on a later one in it)' : ''}`,
              nodeById.get(next)!.scenario,
            );
          }
        }
      } else {
        state.set(top.id, 2);
        stack.pop();
        path.pop();
      }
    }
  }

  const workers = options.workers ?? 1;
  if (!Number.isInteger(workers) || workers < 1) errors.push({ message: `workers must be a positive integer (got ${workers})` });

  return { nodes, byId: nodeById, groups, workers, errors };
}

/** Human explanation of why/when a node runs. */
export function explainNode(plan: Plan, id: string): string {
  const n = plan.byId.get(id);
  if (!n) {
    const close = [...plan.byId.keys()].filter((k) => k.includes(id)).slice(0, 5);
    return `"${id}" is not in the plan.${close.length ? ` Did you mean:\n  ${close.join('\n  ')}` : ''}`;
  }
  const lines = [`${n.id}`, `  ${n.scenario.uri}:${n.scenario.line}  "${n.scenario.name}"`];
  if (n.project) lines.push(`  project: ${n.project}`);
  lines.push(n.pulledInBy ? `  included: not selected, pulled in as a dependency of ${n.pulledInBy.join(', ')}` : '  included: selected');
  lines.push(`  groups: ${n.groups.length ? n.groups.map((g) => `${g} (${plan.groups.get(g)?.mode})`).join(', ') : '(default)'}`);
  lines.push(`  priority: ${n.priority}${n.exclusive ? ', exclusive (runs alone)' : ''}`);
  if (n.locks.length) lines.push(`  locks: ${n.locks.join(', ')}`);
  if (!n.deps.length) lines.push('  waits for: nothing (ready at start)');
  else {
    lines.push('  waits for:');
    for (const d of n.deps) lines.push(`    - ${d.target} [${d.soft ? 'soft: runs whatever its result' : 'hard: skipped if it does not pass'}] via ${d.via}`);
  }
  const dependents = plan.nodes.filter((m) => m.deps.some((d) => d.target === n.id)).map((m) => m.id);
  if (dependents.length) lines.push(`  needed by: ${dependents.join(', ')}`);
  return lines.join('\n');
}

/** Project names: letters, digits, `.`, `_`, `-`; not only digits (ids already use `@<line>` for collisions). */
export const PROJECT_NAME = /^[A-Za-z0-9][\w.-]*$/;

export function isValidProjectName(name: string): boolean {
  return PROJECT_NAME.test(name) && !/^\d+$/.test(name);
}

/** `<id>@<project>`: the id of a scenario's copy in a project. */
export function projectScenarioId(id: string, project: string): string {
  return `${id}@${project}`;
}

/** Split a copy id into base id and project when its last `@` segment is one of `projects`. */
export function splitProjectId(id: string, projects: Iterable<string>): { baseId: string; project?: string } {
  const at = id.lastIndexOf('@');
  if (at > 0) {
    const p = id.slice(at + 1);
    for (const name of projects) if (name === p) return { baseId: id.slice(0, at), project: p };
  }
  return { baseId: id };
}

/**
 * Projects: run the selection once per project. Each project gets its own plan built from the ORIGINAL scenarios
 * (so dependencies, groups and serial features resolve inside the project exactly as without projects), then ids
 * and group names are namespaced with `@<project>` and the plans are merged. Locks and @exclusive stay global
 * (they live on nodes, unchanged). A project's `dependsOn` makes each of its nodes wait (hard) for every node of
 * those projects, and pulls those projects in (whole) when `withDeps`.
 */
function buildProjectsPlan(all: readonly ScenarioInstance[], selected: readonly ScenarioInstance[], options: PlanOptions): Plan {
  const specs = options.projects ?? [];
  const errors: PlanError[] = [];
  const names = new Set<string>();
  for (const p of specs) {
    if (!isValidProjectName(p.name)) {
      errors.push({ message: `projects: invalid name "${p.name}" (letters, digits, ".", "_", "-"; not only digits)` });
    } else if (names.has(p.name)) errors.push({ message: `projects: duplicate name "${p.name}"` });
    names.add(p.name);
  }
  const byName = new Map(specs.map((p) => [p.name, p]));
  for (const p of specs) {
    for (const d of p.dependsOn ?? []) {
      if (!byName.has(d)) errors.push({ message: `projects.${p.name}.dependsOn: unknown project "${d}"` });
      else if (d === p.name) errors.push({ message: `projects.${p.name}.dependsOn: a project cannot depend on itself` });
    }
  }
  // Detect cycles and record prerequisite-first order by finishing each DFS visit after its dependencies.
  const visiting = new Set<string>();
  const done = new Set<string>();
  const cycleAt = (n: string, path: string[]): string[] | undefined => {
    if (done.has(n)) return undefined;
    if (visiting.has(n)) return [...path.slice(path.indexOf(n)), n];
    visiting.add(n);
    for (const d of byName.get(n)?.dependsOn ?? []) {
      if (!byName.has(d) || d === n) continue;
      const c = cycleAt(d, [...path, n]);
      if (c) return c;
    }
    visiting.delete(n);
    done.add(n);
    return undefined;
  };
  for (const p of specs) {
    const c = cycleAt(p.name, []);
    if (c) {
      errors.push({ message: `projects: dependency cycle ${c.join(' -> ')}` });
      break;
    }
  }
  if (errors.length) return { nodes: [], byId: new Map(), groups: new Map(), workers: options.workers ?? 1, errors };

  const filters = new Map<string, (s: ScenarioInstance) => boolean>();
  for (const p of specs) {
    let tagPred: ((tags: string[]) => boolean) | undefined;
    if (p.tags) {
      try {
        tagPred = compileTagExpression(p.tags);
      } catch (e) {
        errors.push({ message: `projects.${p.name}.tags: ${(e as Error).message}` });
      }
    }
    const uris = p.uris ? new Set(p.uris) : undefined;
    filters.set(p.name, (s) => (!uris || uris.has(s.uri)) && (!tagPred || tagPred(s.tags.map((t) => t.name))));
  }
  if (errors.length) return { nodes: [], byId: new Map(), groups: new Map(), workers: options.workers ?? 1, errors };

  // --- selection per project (scenarios pinned to a project via `project` count only there)
  const original = new Map(all.map((s) => [s.id, s]));
  const selection = new Map<string, ScenarioInstance[]>(specs.map((p) => [p.name, []]));
  for (const s of selected) {
    const base = original.get(s.baseId ?? s.id);
    if (!base) {
      errors.push({ message: `Selected scenario "${s.id}" is not among all scenarios`, scenarioId: s.id });
      continue;
    }
    for (const p of specs) {
      if (s.project !== undefined ? s.project === p.name : filters.get(p.name)!(base)) selection.get(p.name)!.push(base);
    }
  }
  const userSelected = new Map([...selection].map(([k, v]) => [k, new Set(v.map((s) => s.id))]));
  // --- project dependencies pull in whole projects
  const pulledProject = new Map<string, string[]>(); // project -> projects that pulled it in
  if (options.withDeps ?? true) {
    const queue = specs.filter((p) => selection.get(p.name)!.length).map((p) => p.name);
    const seen = new Set(queue);
    while (queue.length) {
      const n = queue.shift()!;
      for (const d of byName.get(n)!.dependsOn ?? []) {
        pulledProject.set(d, [...(pulledProject.get(d) ?? []), n]);
        if (seen.has(d)) continue;
        seen.add(d);
        queue.push(d);
      }
    }
    for (const [d] of pulledProject) {
      const have = new Set(selection.get(d)!.map((s) => s.id));
      for (const s of all) if (filters.get(d)!(s) && !have.has(s.id)) selection.get(d)!.push(s);
    }
  }

  // --- one plan per project, namespaced and merged
  const nodes: PlanNode[] = [];
  const groups = new Map<string, PlanGroup>();
  const projects: PlanProject[] = [];
  const errorProjects = new Map<string, { error: PlanError; projects: string[] }>();
  const count = specs.length;
  specs.forEach((p, pi) => {
    const sel = selection.get(p.name)!;
    if (!sel.length) return;
    const { projects: _ignored, ...base } = options;
    const sub = buildBasePlan(all, sel, base);
    for (const e of sub.errors) {
      const key = `${e.message}|${e.uri ?? ''}|${e.line ?? ''}`;
      const hit = errorProjects.get(key);
      if (hit) hit.projects.push(p.name);
      else errorProjects.set(key, { error: e, projects: [p.name] });
    }
    const ns = (id: string) => projectScenarioId(id, p.name);
    const nsGroup = (g: string) => `${g}@${p.name}`;
    for (const n of sub.nodes) {
      const scenario: ScenarioInstance = { ...n.scenario, id: ns(n.scenario.id), baseId: n.scenario.id, project: p.name };
      const pulled =
        n.pulledInBy ?? (!userSelected.get(p.name)!.has(n.id) && pulledProject.has(p.name) ? pulledProject.get(p.name)!.map((x) => `project:${x}`) : undefined);
      nodes.push({
        ...n,
        id: ns(n.id),
        scenario,
        project: p.name,
        groups: n.groups.map(nsGroup),
        deps: n.deps.map((d) => ({ ...d, target: ns(d.target) })),
        order: n.order * count + pi,
        ...(pulled ? { pulledInBy: pulled.map((x) => (x.startsWith('project:') ? x : ns(x))) } : {}),
      });
    }
    for (const g of sub.groups.values()) {
      if (!g.members.length) continue; // a configured group with no members in this project: nothing to schedule or show
      groups.set(nsGroup(g.name), {
        ...g,
        name: nsGroup(g.name),
        baseName: g.name,
        project: p.name,
        dependsOn: g.dependsOn.map(nsGroup),
        members: g.members.map(ns),
      });
    }
    projects.push({ name: p.name, params: { ...(p.params ?? {}) }, use: { ...(p.use ?? {}) }, dependsOn: [...(p.dependsOn ?? [])] });
  });
  for (const { error, projects: ps } of errorProjects.values()) {
    const everywhere = ps.length === projects.length;
    errors.push(everywhere ? error : { ...error, message: `${error.message} (project ${ps.join(', ')})` });
  }
  nodes.sort((a, b) => a.order - b.order);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // project dependencies: every node waits (hard) for every node of the projects it depends on
  const inPlan = new Set(projects.map((p) => p.name));
  for (const p of projects) {
    const targets = p.dependsOn.filter((d) => inPlan.has(d));
    if (!targets.length) continue;
    const before = nodes.filter((n) => targets.includes(n.project!));
    for (const n of nodes) {
      if (n.project !== p.name) continue;
      for (const t of before) if (!n.deps.some((d) => d.target === t.id)) n.deps.push({ target: t.id, soft: false, via: `project:${t.project}` });
    }
  }
  const projectMode = options.projectMode ?? 'serial';
  return {
    nodes, byId, groups, workers: options.workers ?? 1, errors, projects, projectMode,
    ...(projectMode === 'serial' ? { projectOrder: [...done].filter((name) => inPlan.has(name)) } : {}),
  };
}

export type { PlanDependency };
