/**
 * Projects for plugins: read your settings for the current project.
 *
 *   // in a plugin's fixture
 *   defineFixture('browser', async (ctx) => {
 *     const o = projectOptions(ctx, 'playwright', pluginOptions); // pluginOptions + projects[x].use.playwright
 *     ...
 *   }, { scope: 'worker' });
 *
 * The core never reads `use`; each plugin reads the key named after itself. See docs/design/projects.md.
 */
import type { RunContextBase } from './types.js';

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** Deep merge for plain objects; arrays, class instances and functions are replaced, not merged. */
export function mergeDeep<T>(base: T, over: unknown): T {
  if (!isPlain(base) || !isPlain(over)) return (over === undefined ? base : over) as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    out[k] = isPlain(out[k]) && isPlain(v) ? mergeDeep(out[k], v) : v;
  }
  return out as T;
}

/**
 * The plugin's options for the context's project: `defaults` with `ctx.project.use[plugin]` merged over it (plain
 * objects deeply). Without projects (or when the project has no settings for this plugin) returns `defaults`.
 */
export function projectOptions<T extends object>(ctx: Pick<RunContextBase, 'project'> | undefined, plugin: string, defaults: T): T {
  const own = ctx?.project?.use[plugin];
  return own === undefined ? defaults : mergeDeep(defaults, own);
}
