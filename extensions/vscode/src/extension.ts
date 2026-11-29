import * as vscode from 'vscode';
import { join, dirname, basename } from 'node:path';
import { LanguageClient, TransportKind } from 'vscode-languageclient/node.js';
import { installExplorer } from './explorer.js';
import { showConfiguration, activeOptions } from './configuration.js';
import { resolveAdapter, owners, type Catalogue, type RuntimeSettings } from './adapter.js';

const { window, workspace, commands } = vscode;
const selector = { scheme: 'file', pattern: '**/*.{feature,feature.md}' };

export async function activate(context: vscode.ExtensionContext) {
  const disposable = context.subscriptions;
  const log = window.createOutputChannel('bddr');
  const cache = new Map<string, Promise<Catalogue>>();
  let timer: NodeJS.Timeout | undefined;
  let started = false;
  const refresh = () => {
    cache.clear();
    if (started) {
      void client.sendNotification('bddr/refresh');
      clearTimeout(timer);
      timer = setTimeout(() => void explorer.refresh().catch(e=>log.appendLine(String(e))), 300);
    }
  };
  disposable.push(log);

  function project(folder: vscode.WorkspaceFolder, file?: string) {
    if (!workspace.isTrusted) throw new Error('Trust this workspace to load its bddr configuration.');
    const settings = workspace.getConfiguration('bddr', folder.uri);
    const adapter = resolveAdapter(folder.uri.fsPath, file, settings.get<string>('config'), settings.get<string>('cliPath'), {
      language: settings.get<RuntimeSettings['language']>('runtime') ?? 'typescript',
      command: settings.get<string[]>('command'), debugLaunch: settings.get('debugLaunch'),
    });
    const key = 'run:' + (adapter.config ?? adapter.root);
    return { folder, adapter, key, options: activeOptions(context.workspaceState,key) };
  }

  function catalogue(p: ReturnType<typeof project>, file?: string) {
    const key = JSON.stringify([p.adapter.entry, p.adapter.root, p.adapter.config, p.options.profile, file]);
    let result = cache.get(key);
    if (!result) {
      result = p.adapter.catalogue(p.options.profile, file);
      cache.set(key, result);
      result.catch(() => { if (cache.get(key) === result) cache.delete(key); });
    }
    return result;
  }

  const watcher = workspace.createFileSystemWatcher('**/*.{ts,mts,cts,js,mjs,cjs,json,csv,tsv,yaml,yml,xlsx,feature}');
  const invalidate = (uri: vscode.Uri) => {
    if (!/(?:^|\/)(?:node_modules|reports|\.git)\//.test(uri.path)) refresh();
  };
  disposable.push(watcher, watcher.onDidCreate(invalidate), watcher.onDidChange(invalidate), watcher.onDidDelete(invalidate),
    workspace.onDidSaveTextDocument(doc => invalidate(doc.uri)),
    workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('bddr')) refresh(); }));

  disposable.push(commands.registerCommand('bddr.useGherkin', async (resource?: vscode.Uri) => {
    try {
      const folder = resource && workspace.getWorkspaceFolder(resource) || window.activeTextEditor && workspace.getWorkspaceFolder(window.activeTextEditor.document.uri)
        || (workspace.workspaceFolders?.length === 1 ? workspace.workspaceFolders[0] : await window.showWorkspaceFolderPick());
      if (!folder) return;
      const files = workspace.getConfiguration('files',folder.uri);
      const associations = files.get<Record<string,string>>('associations', {});
      const pattern = workspace.workspaceFile ? folder.uri.fsPath.replaceAll('\\','/') + '/**/*.feature' : '*.feature';
      await files.update('associations', { ...associations, [pattern]:'gherkin' }, vscode.ConfigurationTarget.Workspace);
      for (const doc of workspace.textDocuments) {
        if (doc.uri.scheme === 'file' && doc.fileName.endsWith('.feature')
          && workspace.getWorkspaceFolder(doc.uri)?.uri.toString() === folder.uri.toString() && doc.languageId !== 'gherkin') {
          await vscode.languages.setTextDocumentLanguage(doc,'gherkin');
        }
      }
      void window.showInformationMessage('bddr Gherkin enabled for ' + folder.name + '. Step validation uses the bddr registry.');
    } catch (error) { log.appendLine(String(error)); throw error; }
  }));

  const explorer = installExplorer(context,project);
  const client = new LanguageClient('bddrLanguage','bddr Language Server',
    { module:join(context.extensionPath,'dist','server.cjs'),transport:TransportKind.ipc },
    { documentSelector:[selector], outputChannel:log });
  client.onRequest('bddr/scope', ({uri}:{uri:string}) => {
    const resource = vscode.Uri.parse(uri);
    const folder = workspace.getWorkspaceFolder(resource);
    if (!folder || resource.scheme !== 'file') return null;
    const {adapter,options} = project(folder,resource.fsPath);
    return { entry:adapter.entry,root:adapter.root,config:adapter.config,runtime:adapter.runtime,prefix:adapter.prefix,options };
  });
  disposable.push(client,commands.registerCommand('bddr.copyGlue',(snippet:string)=>vscode.env.clipboard.writeText(snippet)),
    commands.registerCommand('bddr.newGlue',async (uri:string,snippet:string)=>{
      const src = vscode.Uri.parse(uri);
      const folder = workspace.getWorkspaceFolder(src);
      if (!folder) return;
      const p = project(folder,src.fsPath);
      const cat = await catalogue(p);
      const loc = cat.steps.find(s=>s.location && /\.([cm]?ts)$/.test(s.location.file))?.location;
      const dest = await window.showSaveDialog({title:'Create glue in a configured steps directory',
        defaultUri:vscode.Uri.file(join(p.adapter.root,loc ? dirname(loc.file) : 'steps',basename(src.fsPath).replace(/\.feature(?:\.md)?$/,'')+'.new.steps.ts')),
        filters:{TypeScript:['ts']}});
      if (!dest) return;
      const keyword = /^(Given|When|Then)\(/.exec(snippet)?.[1];
      if (!keyword) return;
      const edit = new vscode.WorkspaceEdit();
      edit.createFile(dest,{overwrite:false});
      const types=snippet.includes(': DataTable') ? ', type DataTable' : '';
      edit.insert(dest,new vscode.Position(0,0),"import { "+keyword+types+" } from '@bddr/runtime';\n\n"+snippet+"\n");
      if (!await workspace.applyEdit(edit)) { void window.showErrorMessage('Choose a new filename in the steps directory.'); return; }
      await window.showTextDocument(await workspace.openTextDocument(dest));
    }), {dispose:()=>clearTimeout(timer)});
  async function dispatch(id: string, uri?: vscode.Uri, line?: number) {
    const editor = window.activeTextEditor;
    uri ??= editor?.document.uri;
    let folder = uri && workspace.getWorkspaceFolder(uri);
    if (!folder) {
      const folders = workspace.workspaceFolders;
      if (!folders?.length) throw new Error('Open a folder containing a bddr project first.');
      folder = folders.length === 1 ? folders[0] : await window.showWorkspaceFolderPick();
      if (!folder) return;
    }
    const activeFolder = uri && workspace.getWorkspaceFolder(uri);
    const p = project(folder, activeFolder ? uri?.fsPath : undefined);
    if (id === 'configure') return showConfiguration(context,p,refresh);
    const suite = id.endsWith('Suite');
    const atCursor = id.endsWith('AtCursor');
    if (!suite && (!activeFolder || !uri || !/\.feature(?:\.md)?$/.test(uri.fsPath))) throw new Error('Open a .feature or .feature.md file in the workspace to run this selection.');
    const active = workspace.textDocuments.find(doc => doc.uri.toString() === uri?.toString());
    if (activeFolder && active?.isDirty && !(await active.save())) return;
    let target = suite ? undefined : uri!.fsPath;
    if (atCursor) {
      const cursor = line ?? (editor?.selection.active.line ?? 0) + 1;
      const data = (await catalogue(p, target)).bindings!;
      if (data.errors.length) throw new Error(data.errors.map(e => e.message).join('\n'));
      const candidates = owners(data.scenarios, cursor);
      if (!candidates.length) throw new Error('Place the cursor on a scenario header, step, or example row.');
      const lines = [...new Set(candidates.map(s => s.line))];
      let selected = lines[0];
      if (lines.length > 1) {
        const pick = await window.showQuickPick(lines.map(n => ({
          label: candidates.find(s => s.line === n)!.name, description: 'Line ' + n, line: n,
        })), { title: 'Choose the scenario or example row to run' });
        if (!pick) return;
        selected = pick.line;
      }
      target += ':' + selected;
    }
    if (id.startsWith('debug')) {
      if (!(await vscode.debug.startDebugging(folder, p.adapter.debuggerConfig(p.options, target)))) {
        throw new Error('VS Code could not launch the Node debugger.');
      }
    } else {
      const launch = p.adapter.runCommand(p.options, target);
      const task = new vscode.Task({ type: 'bddr' }, folder, 'Run ' + (target ?? 'suite'), 'bddr',
        new vscode.ProcessExecution(launch.executable, launch.args, { cwd: launch.cwd }));
      task.group = vscode.TaskGroup.Test;
      await vscode.tasks.executeTask(task);
    }
  }

  for (const id of ['runSuite', 'runFeature', 'runAtCursor', 'debugAtCursor', 'debugSuite', 'configure']) {
    disposable.push(commands.registerCommand('bddr.' + id, async (uri?: vscode.Uri | string, line?: number) => {
      try { await dispatch(id, typeof uri === 'string' ? vscode.Uri.parse(uri) : uri, line); } catch (e) { void window.showErrorMessage(String(e)); }
    }));
  }
  disposable.push(commands.registerCommand('bddr.refresh', refresh));
  await client.start();
  started = true;
  return { explorer };
}
