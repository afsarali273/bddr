/**
 * Projects on the CLI side: turn config `projects` (or `--matrix`) plus `--project` filters into the core's
 * ProjectSpec list (params resolved, `features` globs resolved to uris). See docs/design/projects.md.
 */
import { isValidProjectName, type ProjectSpec } from '@bddr/core';
import { UsageError, type ProjectConfig } from './config.js';

/** `--matrix browser=chromium,firefox --matrix env=staging,prod` -> 4 projects, named by their values. */
export function matrixProjects(specs: readonly string[]): ProjectConfig[] {
  const dims: Array<{ key: string; values: string[] }> = [];
  for (const raw of specs) {
    const eq = raw.indexOf('=');
    const key = eq > 0 ? raw.slice(0, eq).trim() : '';
    const values = eq > 0 ? raw.slice(eq + 1).split(',').map((v) => v.trim()).filter(Boolean) : [];
    if (!key || !values.length) throw new UsageError(`--matrix expects key=value1,value2 (got "${raw}")`);
    if (dims.some((d) => d.key === key)) throw new UsageError(`--matrix: "${key}" is given twice; list its values once (${key}=a,b)`);
    dims.push({ key, values: [...new Set(values)] });
  }
  let combos: Array<Record<string, string>> = [{}];
  for (const d of dims) combos = combos.flatMap((c) => d.values.map((v) => ({ ...c, [d.key]: v })));
  return combos.map((params) => {
    const name = Object.values(params).join('-');
    if (!isValidProjectName(name)) {
      throw new UsageError(`--matrix: "${name}" is not a usable project name (letters, digits, ".", "_", "-"; not only digits)`);
    }
    return { name, params };
  });
}

/** Simple glob for project names: `*` any run of characters, `?` one character. */
function nameMatcher(pattern: string): (name: string) => boolean {
  if (!/[*?]/.test(pattern)) return (n) => n === pattern;
  const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  return (n) => re.test(n);
}

/**
 * Which projects run: all, or those matching `--project` (names or globs) plus the projects they depend on
 * (unless `withDeps` is false). Unknown names are a usage error.
 */
export function selectProjects(projects: readonly ProjectConfig[], filters: readonly string[] | undefined, withDeps: boolean): ProjectConfig[] {
  if (!filters?.length) return [...projects];
  const byName = new Map(projects.map((p) => [p.name, p]));
  const keep = new Set<string>();
  for (const f of filters) {
    const hits = projects.filter((p) => nameMatcher(f)(p.name));
    if (!hits.length) {
      throw new UsageError(`--project ${f}: no such project. Projects: ${projects.map((p) => p.name).join(', ') || '(none configured)'}`);
    }
    for (const h of hits) keep.add(h.name);
  }
  if (withDeps) {
    const queue = [...keep];
    while (queue.length) {
      for (const d of byName.get(queue.shift()!)?.dependsOn ?? []) {
        if (!keep.has(d) && byName.has(d)) {
          keep.add(d);
          queue.push(d);
        }
      }
    }
  }
  // --no-deps: the projects left out on purpose are dropped from dependsOn (their scenarios simply do not run)
  return projects.filter((p) => keep.has(p.name)).map((p) => (withDeps || !p.dependsOn ? p : { ...p, dependsOn: p.dependsOn.filter((d) => keep.has(d)) }));
}

/**
 * Final params per project: config params < project params < CLI -D. Returns the warnings for -D keys that
 * override a project's own param (one line per key).
 */
export function resolveProjectParams(
  projects: readonly ProjectConfig[],
  runParams: Record<string, string>,
  cliParams: Record<string, string> | undefined,
): { params: Map<string, Record<string, string>>; warnings: string[] } {
  const params = new Map<string, Record<string, string>>();
  const overridden = new Map<string, string[]>();
  for (const p of projects) {
    params.set(p.name, { ...runParams, ...(p.params ?? {}), ...(cliParams ?? {}) });
    for (const k of Object.keys(cliParams ?? {})) {
      if (p.params && k in p.params && p.params[k] !== cliParams![k]) overridden.set(k, [...(overridden.get(k) ?? []), p.name]);
    }
  }
  const warnings = [...overridden].map(
    ([k, names]) => `-D ${k}=${cliParams![k]} overrides the "${k}" param of project${names.length > 1 ? 's' : ''} ${names.join(', ')}`,
  );
  return { params, warnings };
}

/** Core ProjectSpecs. `resolveUris` turns a project's `features` globs into spec uris. */
export async function toProjectSpecs(
  projects: readonly ProjectConfig[],
  params: Map<string, Record<string, string>>,
  resolveUris: (patterns: string[]) => Promise<string[]>,
): Promise<ProjectSpec[]> {
  const out: ProjectSpec[] = [];
  for (const p of projects) {
    if (!p || typeof p.name !== 'string') throw new UsageError('projects: every project needs a "name"');
    const features = p.features === undefined ? undefined : Array.isArray(p.features) ? p.features : [p.features];
    out.push({
      name: p.name,
      ...(p.tags ? { tags: p.tags } : {}),
      ...(features ? { uris: await resolveUris(features) } : {}),
      params: params.get(p.name) ?? {},
      ...(p.use ? { use: p.use } : {}),
      ...(p.dependsOn ? { dependsOn: p.dependsOn } : {}),
    });
  }
  return out;
}
