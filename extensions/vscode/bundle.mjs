import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { dialects } from '@cucumber/gherkin';
await build({ entryPoints: ['src/extension.ts','src/server.ts'], bundle: true, platform:'node',target:'node20',
  format:'cjs',outdir:'dist',outExtension:{'.js':'.cjs'},external:['vscode'], legalComments:'eof' });
const tokens = keys => [...new Set(Object.values(dialects).flatMap(d => keys.flatMap(k => d[k])).map(s=>s.trim()).filter(Boolean))]
  .sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
const grammar = { scopeName:'source.bddr.gherkin', patterns:[
  {name:'comment.line.number-sign',match:'^\\s*#.*$'}, {name:'string.quoted.triple',begin:'^\\s*"""',end:'^\\s*"""'},
  {name:'keyword.control',match:'^\\s*(?:'+tokens(['feature','rule','background','scenario','scenarioOutline','examples'])+')\\s*:'},
  {name:'keyword.control',match:'^\\s*(?:'+tokens(['given','when','then','and','but'])+')'},
  {name:'entity.name.tag',match:'(?<!\\S)@[^\\s]+'},{name:'variable.parameter',match:'<[^<>]+>'},
  {name:'string.quoted.double',begin:'"',end:'"'},{name:'constant.numeric',match:'\\b[0-9]+(?:\\.[0-9]+)?\\b'}
]};
await writeFile('dist/gherkin.tmLanguage.json', JSON.stringify(grammar));
