import { createConnection, ProposedFeatures, TextDocuments, TextDocumentSyncKind, CompletionItemKind,
  InsertTextFormat, DiagnosticSeverity, TextEdit, Range, type CodeLens, type CompletionItem, type Diagnostic } from 'vscode-languageserver/node.js';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { dialects } from '@cucumber/gherkin';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, relative, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { NodeAdapter, glueAt, type Catalogue, type Check, type RunOptions, type RuntimeSettings } from './adapter.js';
import { scenarioTags, stepTags } from './tags.js';

const connection = createConnection(ProposedFeatures.all);
const docs = new TextDocuments(TextDocument);
interface Scope { entry: string; root: string; config?: string; runtime: RuntimeSettings; prefix: string[]; options: RunOptions }
async function scope(uri: string) {
  const s = await connection.sendRequest<Scope | null>('bddr/scope', { uri });
  return s && { adapter: new NodeAdapter(s.entry, s.root, s.config, s.runtime, s.prefix), options: s.options };
}
const indexes = new Map<string, { version: number; result: Promise<Catalogue> }>();
function bindings(doc: TextDocument, adapter: NodeAdapter, options: RunOptions) {
  const cached = indexes.get(doc.uri);
  if (cached?.version === doc.version) return cached.result;
  const result = adapter.catalogue(options.profile, fileURLToPath(doc.uri), doc.getText());
  indexes.set(doc.uri, { version: doc.version, result });
  result.catch(() => { if (indexes.get(doc.uri)?.result === result) indexes.delete(doc.uri); });
  return result;
}

function row(doc: TextDocument, line: number) {
  return doc.getText(Range.create(line, 0, line + 1, 0)).replace(/[\r\n]+$/, '');
}
function syntax(doc: TextDocument, text: string, data: Catalogue) {
  const md = doc.uri.endsWith('.md');
  const markers = md ? /^\s*(?:[*+-]\s+)?/u : /^\s*/u;
  const indent = text.match(markers)![0].length;
  const content = text.slice(indent);
  const lang = data.bindings?.dialect ?? /^\s*#\s*language:\s*([\w-]+)/m.exec(doc.getText())?.[1] ?? 'en';
  const d = dialects[lang] ?? dialects.en!;
  const keyword = [...d.given, ...d.when, ...d.then, ...d.and, ...d.but].find(k => content.startsWith(k));
  return { indent, content, keyword };
}

connection.onInitialize(() => ({ capabilities: { textDocumentSync: TextDocumentSyncKind.Incremental,
  completionProvider: { triggerCharacters: ['@', ':', ' '] }, definitionProvider: true, codeLensProvider: {}, hoverProvider: true, codeActionProvider: true } }));

connection.onCompletion(async p => {
  const doc = docs.get(p.textDocument.uri);
  if (!doc) return [];
  const ctx = await scope(doc.uri);
  if (!ctx) return [];
  const line = row(doc, p.position.line).slice(0, p.position.character);
  const suffix = /(?:^|\s|`)(@[^\s`]*)$/.exec(line)?.[1];
  const data = await bindings(doc, ctx.adapter, ctx.options);
  const { keyword, content, indent } = syntax(doc, line, data);
  if (suffix && (/^`?@/.test(content) || keyword)) {
    const isInline = Boolean(keyword);
    const tags = new Map(Object.entries(isInline ? stepTags : scenarioTags));
    if (!isInline) {
      for (const s of data.bindings?.scenarios ?? []) for (const tag of s.tags) if (!tags.has(tag)) tags.set(tag, 'Tag used in this feature.');
      if (/^@(dependsOn|requires|group):/.test(suffix)) {
        const plan = await ctx.adapter.plan({ profile: ctx.options.profile });
        for (const n of plan.nodes) {
          tags.set('@dependsOn:' + (n.baseId ?? n.id), 'Wait for ' + n.name);
          const file = relative(dirname(fileURLToPath(doc.uri)), resolve(ctx.adapter.root, n.uri)).replaceAll('\\', '/');
          if (resolve(ctx.adapter.root, n.uri) !== fileURLToPath(doc.uri)) tags.set('@requires:' + file, 'Wait for ' + n.featureName);
        }
        for (const g of plan.groups.filter(g => !g.implicit)) for (const prefix of ['@group:', '@dependsOn:group:']) {
          tags.set(prefix + (g.baseName ?? g.name), 'Configured execution group');
        }
      }
    }
    const range = Range.create(p.position.line, p.position.character - suffix.length, p.position.line, p.position.character);
    const quote = doc.uri.endsWith('.md') && !isInline;
    const open = quote && line.at(-suffix.length-1) !== '`' ? '`' : '';
    const close = quote && row(doc,p.position.line)[p.position.character] !== '`' ? '`' : '';
    return [...tags].map(([label, documentation]) => ({ label, documentation, kind: CompletionItemKind.Keyword, textEdit: TextEdit.replace(range, open + label + close) }));
  }
  if (!keyword) return [];
  const range = Range.create(p.position.line, indent + keyword.length, p.position.line, p.position.character);
  const samples: Record<string,string> = { int: '1', float: '1.5', string: '"value"', word: 'value' };
  return data.steps.filter(s => s.kind === 'expression').map((s): CompletionItem => {
    let i = 0;
    const snippet = s.pattern.split(/(\{[^{}]*\})/).map(part => {
      if (part.startsWith('{') && part.endsWith('}')) {
        const n = part.slice(1,-1);
        return '${' + (++i) + ':' + (samples[n] ?? (n || 'value')) + '}';
      }
      return part.replace(/[\\$}]/g, '\\$&');
    }).join('');
    return { label: s.pattern, detail: [s.tags, s.location?.file].filter(Boolean).join(' · '), kind: CompletionItemKind.Function,
      insertTextFormat: InsertTextFormat.Snippet, textEdit: TextEdit.replace(range, snippet) };
  });
});

connection.onCodeLens(async p => {
  const doc = docs.get(p.textDocument.uri);
  const ctx = doc && await scope(doc.uri);
  if (!doc || !ctx) return [];
  const data = (await bindings(doc,ctx.adapter,ctx.options)).bindings;
  if (!data) return [];
  const lenses: CodeLens[] = [];
  const add = (n:number,title:string,command:string) => {
    if (n>0 && n<=doc.lineCount) lenses.push({range:Range.create(n-1,0,n-1,0),command:{title,command,arguments:[doc.uri,n]}});
  };
  if (data.featureLine) add(data.featureLine,'Run feature','bddr.runFeature');
  for (const n of new Set(data.scenarios.map(s=>s.declarationLine))) {
    add(n,'Run scenario','bddr.runAtCursor'); add(n,'Debug','bddr.debugAtCursor');
  }
  return lenses;
});
connection.onDefinition(async p => {
  const doc = docs.get(p.textDocument.uri);
  const ctx = doc && await scope(doc.uri);
  if (!ctx || !doc) return [];
  const data = await bindings(doc, ctx.adapter, ctx.options);

  const line = row(doc,p.position.line);
  const { indent } = syntax(doc,line,data);
  // Use original source so outline placeholders retain their displayed width.
  const end = line.trimEnd().replace(/(?:\s+@(?:repeat|retry|delay|backoff|timeout|concurrency)(?::\S+)?)+$/, '').length;
  const originSelectionRange = Range.create(p.position.line,indent,p.position.line,end);
  if (p.position.character < indent || p.position.character >= end) return [];
  return glueAt(data, p.position.line + 1).map(loc => ({
    originSelectionRange,
    targetUri: pathToFileURL(resolve(ctx.adapter.root, loc.file)).href,
    targetRange: Range.create(loc.line - 1, 0, loc.line - 1, 0),
    targetSelectionRange: Range.create(loc.line - 1, 0, loc.line - 1, 0),
  }));
});
connection.onHover(async p => {
  const doc = docs.get(p.textDocument.uri);
  if (!doc) return;
  const line = row(doc, p.position.line);
  const token = [...line.matchAll(/@[^\s`]+/g)].find(m => m.index! <= p.position.character && m.index! + m[0].length >= p.position.character);
  if (!token) return;
  const ctx = await scope(doc.uri);
  if (!ctx) return;
  const { keyword, content } = syntax(doc, line, await bindings(doc, ctx.adapter, ctx.options));
  if (!keyword && !/^`?@/.test(content)) return;
  const key = token[0].split(/[:=]/)[0];
  const match = Object.entries(keyword ? stepTags : scenarioTags).find(([k]) => k.split(':')[0] === key);
  if (match || !keyword) return { contents: match?.[1] ?? 'Custom tag or scenario metadata.' };
});

const pending = new Map<string, { timer: NodeJS.Timeout; abort: AbortController }>();
function cancel(uri: string) {
  const last = pending.get(uri);
  if (last) { clearTimeout(last.timer); last.abort.abort(); pending.delete(uri); }
}
function schedule(doc: TextDocument) {
  cancel(doc.uri);
  const version = doc.version;
  const abort = new AbortController();
  const timer = setTimeout(async () => {
    try {
      const ctx = await scope(doc.uri);
      if (!ctx || abort.signal.aborted) return;
      const path = fileURLToPath(doc.uri);
      let checks: Check[];
      if (existsSync(path)) {
        const raw = await ctx.adapter.query([...ctx.adapter.args('validate', { profile: ctx.options.profile }), '--json', '--stdin', path],
          doc.getText(), [1], abort.signal);
        checks = JSON.parse(raw).diagnostics.filter((c: Check) => c.uri && resolve(ctx.adapter.root, c.uri) === path);
      } else {
        const data = await bindings(doc, ctx.adapter, ctx.options);
        checks = (data.bindings?.errors ?? []).map(e => ({ ...e, severity: 'error', code: 'parse' }));
        for (const s of data.bindings?.scenarios ?? []) for (const step of s.steps) {
          if (step.definitions.length !== 1) checks.push({ line: step.line, code: step.definitions.length ? 'ambiguous-step' : 'undefined-step',
            message: 'Expected one matching definition for ' + step.text, severity: 'error' });
        }
      }
      if (abort.signal.aborted || docs.get(doc.uri)?.version !== version) return;
      const diagnostics: Diagnostic[] = [...new Map(checks.map(c => [[c.line,c.code,c.message].join('|'), c])).values()].map(c => {
        const n = Math.max(0,(c.line ?? 1)-1);
        return { range: Range.create(n,0,n,row(doc,n).length), message: c.message, code: c.code, source: 'bddr',
          severity: c.severity === 'error' ? DiagnosticSeverity.Error : DiagnosticSeverity.Warning };
      });
      await connection.sendDiagnostics({ uri: doc.uri, version, diagnostics });
    } catch (err) {
      if (!abort.signal.aborted) {
        connection.console.warn(String(err));
        await connection.sendDiagnostics({ uri: doc.uri, version, diagnostics: [{ range: Range.create(0,0,0,0),
          severity: DiagnosticSeverity.Warning, source: 'bddr', message: 'Could not validate this feature: ' + String(err).slice(0,500) }] });
      }
    } finally { if (pending.get(doc.uri)?.abort === abort) pending.delete(doc.uri); }
  }, 350);
  pending.set(doc.uri, { timer, abort });
}
connection.onCodeAction(async p => {
  const doc = docs.get(p.textDocument.uri);
  if (!doc || !p.context.diagnostics.some(d => d.code === 'undefined-step')) return [];
  const ctx = await scope(doc.uri);
  if (!ctx) return [];
  const data = await bindings(doc, ctx.adapter, ctx.options);
  const step = data.bindings?.scenarios.flatMap(s => s.steps).find(s => s.line === p.range.start.line + 1 && s.snippet);
  if (!step?.snippet) return [];
  const args = [doc.uri, step.snippet];
  const actions = [{ title:'Copy bddr glue for this step',kind:'quickfix',command:{title:'Copy glue',command:'bddr.copyGlue',arguments:[step.snippet]} }];
  if(data.language==='typescript') actions.unshift({title:'Create a TypeScript glue file for this step',kind:'quickfix',
    command:{title:'Create glue file',command:'bddr.newGlue',arguments:args}});
  return actions;
});
docs.onDidChangeContent(e => schedule(e.document));
docs.onDidClose(e => { const uri = e.document.uri; cancel(uri); indexes.delete(uri); void connection.sendDiagnostics({ uri, diagnostics: [] }); });
connection.onNotification('bddr/refresh', () => { indexes.clear(); for (const doc of docs.all()) schedule(doc); void connection.sendRequest('workspace/codeLens/refresh').catch(()=>{}); });
docs.listen(connection);
connection.listen();
