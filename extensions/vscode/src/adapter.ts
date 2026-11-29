import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const execute = promisify(execFile);
const configNames = ['ts', 'mts', 'js', 'mjs', 'json'].map(ext => 'bddr.config.' + ext);

export interface RunOptions {
  profile?: string;
  project?: string;
  tags?: string;
  workers?: string;
  projects?: string[];
}
export interface Definition {
  id: string;
  kind: 'expression' | 'regex';
  pattern: string;
  tags?: string;
  location?: { file: string; line: number };
}
export interface BoundScenario {
  id: string;
  name: string;
  line: number;
  declarationLine: number;
  tags: string[];
  steps: { line: number; text: string; definitions: string[]; snippet?: string }[];
}
export interface Catalogue {
  schemaVersion: 1;
  language: string;
  steps: Definition[];
  bindings?: {
    featureLine?: number;
    dialect?: string;
    scenarios: BoundScenario[];
    errors: { message: string; line?: number }[];
  };
}

export interface PlanNode { id: string; baseId: string; project?: string; uri: string; line: number; declarationLine: number; featureLine: number; name: string; featureName: string; example?: { index: number } }
export interface EditorPlan { nodes: PlanNode[]; groups: { name: string; baseName?: string; implicit?: boolean }[]; errors: { message: string }[] }
export interface RuntimeSettings {
  language: 'typescript' | 'java' | 'python';
  command?: string[];
  debugLaunch?: Record<string, unknown>;
}
export interface Check { uri?: string; location?: string; line?: number; severity: 'error'|'warning'; code: string; message: string }

export function findConfig(folder: string, file?: string): string | undefined {
  let dir = file ? dirname(file) : folder;
  while (true) {
    const found = configNames.map(name => join(dir, name)).find(existsSync);
    if (found) return found;
    if (dir === folder || dirname(dir) === dir) return;
    dir = dirname(dir);
  }
}

/** Resolve the actual Node entry on Windows too, where .bin/bddr is a shell shim. */
export function nodeEntry(root: string, override?: string): string {
  if (override) {
    if (existsSync(override)) return override;
    throw new Error('Cannot find bddr.cliPath at ' + override);
  }
  const req = createRequire(join(root, 'package.json'));
  for (const dir of req.resolve.paths('@bddr/cli') ?? []) {
    const pkg = join(dir, '@bddr', 'cli', 'package.json');
    if (!existsSync(pkg)) continue;
    const { bin } = JSON.parse(readFileSync(pkg, 'utf8'));
    const entry = resolve(dirname(pkg), bin.bddr);
    if (existsSync(entry)) return entry;
  }
  throw new Error('Install @bddr/cli in this project, build the monorepo, or set bddr.cliPath.');
}

export function resolveAdapter(folder: string, file: string | undefined, configPath?: string, cliPath?: string, runtime: RuntimeSettings = { language: 'typescript' }) {
  const config = configPath ? resolve(folder, configPath) : findConfig(folder, file);
  const root = config ? dirname(config) : folder;
  if (runtime.language !== 'typescript') {
    const [program, ...args] = runtime.command ?? [];
    if (!program) throw new Error('Set bddr.command to the executable and arguments for the ' + runtime.language + ' runner.');
    return new NodeAdapter(program, root, config, runtime, args);
  }
  return new NodeAdapter(nodeEntry(root, cliPath && resolve(folder, cliPath)), root, config);
}

export class NodeAdapter {
  constructor(readonly entry: string, readonly root: string, readonly config?: string,
    readonly runtime: RuntimeSettings = { language: 'typescript' }, readonly prefix: string[] = []) {}

  private invocation(args: string[]) {
    return this.runtime.language === 'typescript' ? { executable: 'node', args: [this.entry, ...args], cwd: this.root }
      : { executable: this.entry, args: [...this.prefix, ...args], cwd: this.root };
  }

  async query(args: string[], input?: string, allowCodes: number[] = [], signal?: AbortSignal): Promise<string> {
    const cmd = this.invocation(args);
    const request = execute(cmd.executable, cmd.args, { cwd: this.root, timeout: 60_000, maxBuffer: 64 * 1024 * 1024, signal });
    request.child.stdin?.on('error', () => { /* process error is reported by execFile */ });
    request.child.stdin?.end(input);
    try { return (await request).stdout; }
    catch (error) {
      const e = error as {code?: number; stdout?: string};
      if (typeof e.code === 'number' && allowCodes.includes(e.code) && e.stdout) return e.stdout;
      throw error;
    }
  }

  async plan(options: RunOptions, signal?: AbortSignal): Promise<EditorPlan> {
    return JSON.parse(await this.query([...this.args('plan', options), '--plan-format', 'json'], undefined, [2], signal));
  }

  args(command: string, options: RunOptions, target?: string, debug = false): string[] {
    const args = [command];
    if (this.config) args.push('--config', this.config);
    if (options.profile) args.push('--profile', options.profile);
    if (['run', 'plan', 'validate'].includes(command)) {
      for (const name of options.projects ?? (options.project ? [options.project] : [])) args.push('--project', name);
      if (options.tags) args.push('--tags', options.tags);
      if (debug) args.push('--debug');
      else if (options.workers) args.push('--workers', options.workers);
      if (target) args.push(target);
    }
    return args;
  }

  async catalogue(profile?: string, file?: string, input?: string, signal?: AbortSignal): Promise<Catalogue> {
    const args = [...this.args('steps', { profile }), '--json'];
    if (file) args.push('--bindings', file);
    if (input !== undefined) args.push('--stdin');
    const stdout = await this.query(args, input, [], signal);
    const data = JSON.parse(stdout);
    if (data.schemaVersion !== 1 || !Array.isArray(data.steps)) {
      throw new Error('Unsupported bddr step catalogue. This extension reads schemaVersion 1.');
    }
    if (file && !Array.isArray(data.bindings?.scenarios)) {
      throw new Error('Update the project CLI to a build that supports steps --json --bindings.');
    }
    return data;
  }

  runCommand(options: RunOptions, target?: string) {
    return this.invocation(this.args('run', options, target));
  }

  debuggerConfig(options: RunOptions, target?: string, extra: string[] = []) {
    const args = [...this.args('run', options, target, true), ...extra];
    if (this.runtime.language !== 'typescript') {
      const launch = this.runtime.debugLaunch;
      if (!launch || !(launch.mainClass || launch.program || launch.module)) {
        throw new Error('Set bddr.debugLaunch with the Java mainClass or Python module/program for this runner.');
      }
      return { ...launch, name: 'bddr', type: this.runtime.language === 'java' ? 'java' : 'debugpy',
        request: 'launch', cwd: this.root, args: [...(Array.isArray(launch.args) ? launch.args : []), ...args] };
    }
    return {
      name: 'bddr', type: 'node', request: 'launch', program: this.entry,
      cwd: this.root, args, runtimeArgs: ['--enable-source-maps'],
      console: 'integratedTerminal', sourceMaps: true, pauseForSourceMap: true,
      resolveSourceMapLocations: [this.root.replaceAll('\\', '/') + '/**', '!**/node_modules/**'], skipFiles: ['<node_internals>/**'],
    };
  }
}

export function owners(scenarios: BoundScenario[], line: number) {
  return scenarios.filter(s => s.line === line || s.declarationLine === line || s.steps.some(st => st.line === line));
}

export function glueAt(data: Catalogue, line: number) {
  const ids = new Set(data.bindings?.scenarios.flatMap(s =>
    s.steps.filter(step => step.line === line).flatMap(step => step.definitions)));
  return data.steps.flatMap(s => ids.has(s.id) && s.location ? [s.location] : []);
}
