import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { dialects } from '@cucumber/gherkin';
await build({ entryPoints: ['src/extension.ts','src/server.ts'], bundle: true, platform:'node',target:'node20',
  format:'cjs',outdir:'dist',outExtension:{'.js':'.cjs'},external:['vscode'], legalComments:'eof' });
const tokens = keys => [...new Set(Object.values(dialects).flatMap(d => keys.flatMap(k => d[k])).map(s=>s.trim()).filter(Boolean))]
  .sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');

const values = [
  {name:'entity.name.tag.bddr',match:'(?<!\\S)@[^\\s]+'},
  {name:'variable.parameter.bddr',match:'<[^<>]+>'},
  {name:'string.quoted.double.bddr',begin:'"',end:'"',patterns:[{name:'variable.parameter.bddr',match:'<[^<>]+>'}]},
  {name:'constant.numeric.bddr',match:'\\b[0-9]+(?:\\.[0-9]+)?\\b'},
];
const grammar = { scopeName:'source.bddr.gherkin', patterns:[
  {name:'comment.line.number-sign.bddr',match:'^\\s*#.*$'},
  {name:'string.quoted.triple.bddr',begin:'^\\s*"""',end:'^\\s*"""'},
  {match:'^\\s*('+tokens(['feature','rule','background','scenario','scenarioOutline','examples'])+')(\\s*:)(.*)$',
    captures:{1:{name:'keyword.control.heading.bddr'},2:{name:'punctuation.separator.bddr'},3:{name:'entity.name.section.bddr'}}},
  {begin:'^\\s*('+tokens(['given','when','then','and','but'])+')(?=\\s|$)',end:'$',
    beginCaptures:{1:{name:'keyword.control.step.bddr'}},contentName:'meta.step.text.bddr',patterns:values},
  {begin:'^\\s*(?=\\|)',end:'$',contentName:'string.table.bddr',patterns:[
    {name:'punctuation.separator.table.bddr',match:'\\|'},...values]},
  ...values
]};
await writeFile('dist/gherkin.tmLanguage.json', JSON.stringify(grammar));
