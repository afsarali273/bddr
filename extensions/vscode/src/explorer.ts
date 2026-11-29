import * as v from 'vscode';
import { spawn } from 'node:child_process';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as wait } from 'node:timers/promises';
import type { BddrEvent } from '@bddr/core';
import type { NodeAdapter, PlanNode, RunOptions } from './adapter.js';

export interface ProjectContext { folder: v.WorkspaceFolder; adapter: NodeAdapter; key: string; options: RunOptions }
export type ProjectLookup = (folder: v.WorkspaceFolder, file?: string) => ProjectContext;
interface Suite {
  item: v.TestItem; folder: v.WorkspaceFolder; config?: string; tests: Map<string,v.TestItem>; loaded: boolean; loading?: Promise<void>;
}

function testTask(adapter: NodeAdapter, options: RunOptions, extra: string[], token: v.CancellationToken, output: (line:string) => void) {
  const cmd = adapter.runCommand(options);
  const ipc = adapter.runtime.language === 'typescript';
  const child = spawn(cmd.executable, [...cmd.args,...extra], { cwd: cmd.cwd, stdio: ['ignore','pipe','pipe',ipc ? 'ipc' : 'ignore'] });
  for (const stream of [child.stdout!, child.stderr!]) {
    stream.setEncoding('utf8');
    stream.on('data', text => output(String(text).replace(/\r?\n/g,'\r\n')));
  }
  let force: NodeJS.Timeout | undefined;
  const stop = () => {
    if (child.exitCode !== null || child.signalCode) return;
    if (ipc && child.connected) child.send({type:'bddr.cancel'}, () => {});
    else child.kill('SIGINT');
    force ??= setTimeout(() => child.kill('SIGKILL'), 4000);
  };
  const listener = token.onCancellationRequested(stop);
  if (token.isCancellationRequested) stop();
  return new Promise<number>((done, fail) => {
    child.on('error', fail);
    child.on('close', code => done(code ?? 1));
  }).finally(() => { listener.dispose(); clearTimeout(force); });
}

async function debugTask(p: ProjectContext, extra: string[], marker: string, token: v.CancellationToken) {
  let session: v.DebugSession | undefined;
  let finish!: () => void;
  const ended = new Promise<void>(r => { finish = r; });
  const start = v.debug.onDidStartDebugSession(s => {
    if (s.configuration.bddrRunId === marker) { session = s; if (token.isCancellationRequested) void v.debug.stopDebugging(s); }
  });
  const end = v.debug.onDidTerminateDebugSession(s => { if (s.configuration.bddrRunId === marker) finish(); });
  const cancel = token.onCancellationRequested(() => { if (session) void v.debug.stopDebugging(session); });
  try {
    if (token.isCancellationRequested) return 1;
    const launch = { ...p.adapter.debuggerConfig(p.options, undefined, extra), bddrRunId: marker };
    if (!await v.debug.startDebugging(p.folder, launch)) throw Error('Debugger launch failed');
    await ended;
    return 0;
  } finally { start.dispose(); end.dispose(); cancel.dispose(); }
}

/** Follow a dedicated reporter file. User reporters and stdout remain independent. */
async function follow(file: string, finished: Promise<number>, handle: (value:BddrEvent)=>Promise<void>) {
  let done = false;
  const completion = finished.finally(() => { done = true; });
  void completion.catch(() => {});
  let offset = 0;
  let pending = '';
  const decoder = new StringDecoder('utf8');
  let fd: Awaited<ReturnType<typeof open>> | undefined;
  try {
    for (;;) {
      const final = done;
      if (!fd) {
        try { fd = await open(file, 'r'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
      }
      if (fd) {
        const buffer = Buffer.allocUnsafe(65536);
        for (;;) {
          const { bytesRead } = await fd.read(buffer,0,buffer.length,offset);
          if (!bytesRead) break;
          offset += bytesRead;
          pending += decoder.write(buffer.subarray(0, bytesRead));
          let newline;
          while ((newline = pending.indexOf('\n')) >= 0) {
            const line = pending.slice(0,newline); pending = pending.slice(newline+1);
            if (line.trim()) await handle(JSON.parse(line));
          }
        }
      }
      if (final) break;
      await wait(70);
    }
    if (pending.trim()) await handle(JSON.parse(pending + decoder.end()));
    return await completion;
  } finally { await fd?.close(); }
}

export function installExplorer(context: v.ExtensionContext, lookup: ProjectLookup) {
  const controller = v.tests.createTestController('bddr', 'bddr');
  const suites = new Map<string,Suite>();
  const scenarioIds = new WeakMap<v.TestItem,string>();
  function child(parent: v.TestItem, id: string, label: string, uri?: v.Uri) {
    let item = parent.children.get(id);
    if (!item) { item = controller.createTestItem(id,label,uri); parent.children.add(item); }
    item.label = label;
    return item;
  }
  function add(s: Suite, root: string, n: Pick<PlanNode,'id'|'project'|'uri'|'line'|'name'|'featureName'|'example'> & Partial<Pick<PlanNode,'baseId'|'declarationLine'|'featureLine'>>) {
    const project = n.project ? child(s.item,'project:'+n.project,n.project) : s.item;
    const uri = v.Uri.file(resolve(root,n.uri));
    const feature = child(project,'feature:'+n.uri,n.featureName || basename(n.uri),uri);
    feature.description = n.uri;
    if (n.featureLine) feature.range = new v.Range(Math.max(0,n.featureLine-1),0,Math.max(0,n.featureLine-1),0);
    // The declaration line (Scenario:/Scenario Outline:) gets its own runnable item so Scenario Outlines
    // get a run button at their header, not only on each generated Example row underneath.
    const declLine = n.declarationLine || n.line;
    const outline = child(feature,'scenario:'+(n.baseId || n.id),n.name,uri);
    outline.range = new v.Range(Math.max(0,declLine-1),0,Math.max(0,declLine-1),0);
    let item = outline;
    if (n.example) {
      item = child(outline,'example:'+n.id,'Example ' + n.example.index,uri);
      item.range = new v.Range(Math.max(0,n.line-1),0,Math.max(0,n.line-1),0);
    }
    s.tests.set(n.id,item); scenarioIds.set(item,n.id);
    return item;
  }
  async function discover() {
    const found = new Set<string>();
    for (const folder of v.workspace.workspaceFolders ?? []) {
      const cfg = v.workspace.getConfiguration('bddr',folder.uri);
      const explicit = cfg.get<string>('config');
      const files = explicit ? [v.Uri.file(resolve(folder.uri.fsPath,explicit))] :
        await v.workspace.findFiles(new v.RelativePattern(folder,'**/bddr.config.{ts,mts,js,mjs,json}'), '**/{node_modules,.git,dist,reports}/**');
      const roots = files.length ? files : [undefined];
      for (const f of roots) {
        const id = f?.fsPath ?? folder.uri.fsPath;
        found.add(id);
        if (suites.has(id)) continue;
        const item = controller.createTestItem(id, f ? v.workspace.asRelativePath(f,true) : folder.name, f);
        item.canResolveChildren = true;
        suites.set(id,{item,folder,config:f?.fsPath,tests:new Map(),loaded:false});
        controller.items.add(item);
      }
    }
    for (const id of suites.keys()) if (!found.has(id)) { controller.items.delete(id); suites.delete(id); }
  }
  async function load(s: Suite) {
    if (s.loaded) return;
    if (s.loading) return s.loading;
    s.item.busy = true;
    s.loading = (async () => {
      const p = lookup(s.folder,s.config);
      const plan = await p.adapter.plan(p.options);
      if (plan.errors.length) throw Error(plan.errors.map(e=>e.message).join('\n'));
      s.tests.clear();
      const keep = new Set<v.TestItem>();
      for (const n of plan.nodes) {
        let item: v.TestItem | undefined = add(s,p.adapter.root,n);
        while (item && item !== s.item) { keep.add(item); item = item.parent; }
      }
      function prune(parent:v.TestItem) {
        parent.children.forEach(item => { if (keep.has(item)) prune(item); else parent.children.delete(item.id); });
      }
      prune(s.item);
      s.loaded = true; s.item.error = undefined;
    })().catch(e => { s.item.error = String(e); }).finally(() => { s.loading = undefined; s.item.busy = false; });
    return s.loading;
  }
  controller.resolveHandler = async item => {
    if (!item) return discover();
    const s = suites.get(item.id);
    if (s) await load(s);
  };
  async function refresh() {
    await discover();
    for (const s of suites.values()) if (s.loaded || s.item.error) { await s.loading; s.loaded=false; await load(s); }
  }
  controller.refreshHandler = refresh;
  function selected(request: v.TestRunRequest, s: Suite) {
    const result: string[] = [];
    const walk = (item:v.TestItem, included:boolean) => {
      if (request.exclude?.includes(item)) return;
      included ||= request.include?.includes(item) ?? false;
      const id = scenarioIds.get(item);
      if (id && included) result.push(id);
      item.children.forEach(c => walk(c,included));
    };
    walk(s.item, !request.include);
    return result;
  }
  async function runSuite(s: Suite, ids: string[], whole: boolean, run: v.TestRun, token:v.CancellationToken, debug:boolean) {
    const p = lookup(s.folder,s.config);
    const dir = await mkdtemp(join(tmpdir(),'bddr-test-'));
    const file = join(dir,'events.ndjson');
    const complete = new Set<string>();
    const active = new Set(ids);
    let summary: boolean | undefined;
    let attachments = 0;
    let failDetail: string | undefined;
    run.onDidDispose(() => { void rm(dir,{recursive:true,force:true}); });
    const finish = async (e: BddrEvent) => {
      if (e.type === 'planReady') for (const n of e.scenarios) {
        const t = s.tests.get(n.id) ?? add(s,p.adapter.root,n);
        active.add(n.id); run.enqueued(t);
      }
      const id = 'scenarioId' in e ? e.scenarioId : undefined;
      const t = id ? s.tests.get(id) : undefined;
      if (e.type === 'runFinished') { summary=e.success; failDetail=e.error?.message ?? failDetail; }
      if (e.type === 'hookFinished' && e.error) failDetail = e.hookName + ': ' + e.error.message;
      if (e.type === 'scenarioStarted' && t) { complete.delete(t.id); run.started(t); }
      const attachment = e.type === 'attachment' ? e : e.type === 'log' ? e.attachment : undefined;
      if (attachment) {
        const dest = join(dir, String(++attachments) + '-' + basename(attachment.name ?? 'attachment').replace(/[^\w.-]/g,'_'));
        await writeFile(dest, Buffer.from(attachment.body,attachment.encoding === 'base64' ? 'base64':'utf8'));
        run.appendOutput('Attachment: ' + dest + '\r\n', new v.Location(v.Uri.file(dest),new v.Position(0,0)), t);
      }
      if (e.type === 'scenarioFinished' && t) {
        const detail = e.error?.message ?? e.reason ?? e.status;
        run.appendOutput(t.label + ' · attempt ' + e.attempt + ' · ' + detail +
          (e.flaky ? ' (flaky)' : '') + (e.quarantined ? ' (quarantined)' : '') + '\r\n', undefined,t);
        if (e.willRetry) return;
        if (e.status === 'passed') run.passed(t,e.durationMs);
        else if (e.status === 'skipped') run.skipped(t);
        else run.failed(t,new v.TestMessage(detail),e.durationMs);
        complete.add(t.id);
      }
    };
    const args = [...(whole ? [] : ids.flatMap(id => ['--scenario-id',id])), '-f','ndjson:'+file];
    const cancel = new v.CancellationTokenSource();
    const listener = token.onCancellationRequested(() => cancel.cancel());
    if (token.isCancellationRequested) cancel.cancel();
    const process = debug ? debugTask(p,args,dir,cancel.token) : testTask(p.adapter,p.options,args,cancel.token,text => run.appendOutput(text));
    try {
      const code = await follow(file,process,finish);
      if (!token.isCancellationRequested && (summary === undefined || code === 2 || summary === false)) {
        run.errored(s.item,new v.TestMessage(failDetail ?? (summary === undefined ? 'bddr exited without a final event (exit ' + code + '). See test output.' : 'bddr reported a failed run. See test output.')));
      }
    } finally {
      cancel.cancel(); listener.dispose(); cancel.dispose();
      await process.catch(()=>{});
      for (const id of active) { const t = s.tests.get(id); if (t && !complete.has(t.id)) run.skipped(t); }
      await rm(file,{force:true});
      if (attachments === 0) await rm(dir,{recursive:true,force:true});
    }
  }

  async function execute(request:v.TestRunRequest, token:v.CancellationToken, debug:boolean) {
    const run = controller.createTestRun(request);
    try {
      await discover();
      for (const s of suites.values()) {
        if (token.isCancellationRequested || run.token.isCancellationRequested) break;
        if (request.include && !request.include.some(t => { while(t.parent)t=t.parent; return t===s.item; })) continue;
        await load(s);
        if (s.item.error) { run.errored(s.item,new v.TestMessage(String(s.item.error))); continue; }
        const ids=selected(request,s);
        if (!ids.length) continue;
        const cancel = new v.CancellationTokenSource();
        const stops=[token,run.token].map(t=>t.onCancellationRequested(()=>cancel.cancel()));
        if (token.isCancellationRequested || run.token.isCancellationRequested) cancel.cancel();
        try { await runSuite(s,ids,ids.length===s.tests.size,run,cancel.token,debug); }
        catch(e) { run.errored(s.item,new v.TestMessage(String(e))); }
        finally { stops.forEach(x=>x.dispose()); cancel.dispose(); }
      }
    } finally { run.end(); }
  }
  controller.createRunProfile('Run with bddr',v.TestRunProfileKind.Run,(r,t)=>execute(r,t,false),true);
  controller.createRunProfile('Debug with bddr',v.TestRunProfileKind.Debug,(r,t)=>execute(r,t,true),true);
  context.subscriptions.push(controller,v.workspace.onDidChangeWorkspaceFolders(()=>void refresh()));
  return { controller, refresh, execute };
}
