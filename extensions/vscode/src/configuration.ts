import * as v from 'vscode';
import { randomUUID } from 'node:crypto';
import type { RunOptions } from './adapter.js';
import type { ProjectContext } from './explorer.js';

interface Preset { name: string; options: RunOptions }
interface Library { active: string; presets: Preset[] }
function library(state: v.Memento, key: string): Library {
  return state.get<Library>('presets:'+key) ?? { active:'Default', presets:[{name:'Default',options:state.get<RunOptions>(key,{})}] };
}
export function activeOptions(state: v.Memento, key:string) {
  const lib = library(state,key);
  return lib.presets.find(p=>p.name===lib.active)?.options ?? {};
}
export function showConfiguration(context:v.ExtensionContext,p:ProjectContext,refresh:()=>void) {
  const panel=v.window.createWebviewPanel('bddr.settings','bddr Run Configurations',v.ViewColumn.Active,
    { enableScripts:true, localResourceRoots:[] });
  const nonce=randomUUID();
  const send = () => panel.webview.postMessage({ type:'library', ...library(context.workspaceState,p.key), root:v.workspace.asRelativePath(p.adapter.config ?? p.adapter.root,true) });
  panel.webview.onDidReceiveMessage(async m => {
    try {
      if (m.type==='ready') { await send(); return; }
      if (!['save','preview'].includes(m.type)) return;
      if (![m.name,m.profile,m.projects,m.tags,m.workers].every(x=>typeof x==='string')) throw Error('Invalid run configuration');
      const name=m.name.trim();
      if (!name) throw Error('Enter a configuration name.');
      if (m.workers && !/^[1-9]\d*$/.test(m.workers)) throw Error('Workers must be a positive integer.');
      const options:RunOptions={profile:m.profile.trim(),projects:[...new Set<string>((m.projects as string).split(',').map(x=>x.trim()).filter(Boolean))],tags:m.tags.trim(),workers:m.workers.trim()};
      if (m.type==='preview') {
        const plan=await p.adapter.query(p.adapter.args('plan',options),undefined,[2]);
        await panel.webview.postMessage({type:'plan',text:plan});
      } else {
        const lib=library(context.workspaceState,p.key);
        const presets=[...lib.presets.filter(x=>x.name!==name),{name,options}];
        await context.workspaceState.update('presets:'+p.key,{active:name,presets});
        refresh(); await send();
        await panel.webview.postMessage({type:'status',text:'Active configuration: '+name});
      }
    } catch(e) { await panel.webview.postMessage({type:'status',text:String(e)}); }
  },undefined,context.subscriptions);
  panel.webview.html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
  <style nonce="${nonce}">
  body{font:var(--vscode-font-size) var(--vscode-font-family);color:var(--vscode-foreground);padding:24px clamp(16px,5vw,64px);max-width:840px;margin:auto}h1{font-size:24px;font-weight:550;margin:0 0 8px}#root,small{color:var(--vscode-descriptionForeground);overflow-wrap:anywhere}form{margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:18px}label{display:grid;gap:6px;font-weight:550}.wide{grid-column:1/-1}input,select{box-sizing:border-box;width:100%;background:var(--vscode-input-background);color:var(--vscode-input-foreground);border:1px solid var(--vscode-input-border,var(--vscode-panel-border));padding:8px;font:inherit}button{font:inherit;color:var(--vscode-button-foreground);background:var(--vscode-button-background);padding:8px 14px;border:0;cursor:pointer}button+button{color:var(--vscode-button-secondaryForeground);background:var(--vscode-button-secondaryBackground);margin-left:8px}input:focus,select:focus,button:focus{outline:1px solid var(--vscode-focusBorder)}pre{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55;border-left:2px solid var(--vscode-focusBorder);padding:12px;background:var(--vscode-textCodeBlock-background)}small{font-weight:400}#status{margin-top:15px}@media(max-width:550px){form{grid-template-columns:1fr}}</style></head>
  <body><h1>Run configurations</h1><div id="root"></div><form>
  <label>Saved configuration<select id="saved"></select></label><label>Name<input required id="name"></label>
  <label>Profile<input id="profile" placeholder="Config default"></label><label>Workers<input id="workers" type="number" min="1" placeholder="Config default"></label>
  <label class="wide">Projects<input id="projects" placeholder="chromium, firefox"><small>Enter project names or globs separated by commas.</small></label>
  <label class="wide">Tag expression<input id="tags" placeholder="@checkout and not @wip"></label>
  <div class="wide"><button type="submit">Save and activate</button><button type="button" id="preview">Preview plan</button></div></form>
  <div id="status" role="status"></div><pre id="plan" hidden></pre>
  <script nonce="${nonce}">const api=acquireVsCodeApi(), el=id=>document.getElementById(id);let presets=[];
  function fill(name){const p=presets.find(x=>x.name===name),o=p?.options||{};el('name').value=name;for(const key of ['workers','tags','profile'])el(key).value=o[key]||'';el('projects').value=(o.projects||[o.project].filter(Boolean)).join(', ');el('plan').hidden=true;}
  function submit(type){const m={type};for(const key of ['name','profile','workers','tags','projects'])m[key]=el(key).value;api.postMessage(m);}
  el('saved').onchange=()=>fill(el('saved').value);document.querySelector('form').onsubmit=e=>{e.preventDefault();submit('save')};el('preview').onclick=()=>submit('preview');
  window.addEventListener('message',e=>{const d=e.data;if(d.type==='library'){presets=d.presets;el('root').textContent=d.root;el('saved').replaceChildren(...presets.map(p=>new Option(p.name,p.name)),new Option('New configuration…',''));el('saved').value=d.active;fill(d.active);}
  if(d.type==='plan'){el('plan').hidden=false;el('plan').textContent=d.text;}if(d.type==='status')el('status').textContent=d.text;});api.postMessage({type:'ready'});</script></body></html>`;
}
