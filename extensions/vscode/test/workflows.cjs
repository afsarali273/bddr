const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const v=require('vscode');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function eventually(read,test) {
  for(let i=0;i<100;i++){const value=await read();if(test(value))return value;await wait(100);}
  throw Error('Condition did not settle: '+test);
}
function children(item) { const a=[]; item.children.forEach(t=>a.push(t));return a; }

exports.run=async function(explorer,screen) {
  const [shop,orders]=v.workspace.workspaceFolders;
  const file=v.Uri.joinPath(shop.uri,'features','checkout.feature');
  const doc=await v.workspace.openTextDocument(file);
  const edit=await v.window.showTextDocument(doc);
  const original=doc.getText();
  const replace=async text=>{ assert.ok(await edit.edit(b=>b.replace(new v.Range(doc.positionAt(0),doc.positionAt(doc.getText().length)),text))); };
  await replace('# language: fr\nFonctionnalité: Paiement\n  Scénario: Acheter\n    Quand they pay 7.50\n    Alors the moon ships my order\n');
  const links=await v.commands.executeCommand('vscode.executeDefinitionProvider',file,new v.Position(3,14));
  assert.equal(links.length,1);
  const complete=await v.commands.executeCommand('vscode.executeCompletionItemProvider',file,new v.Position(3,10));
  assert.ok(complete.items.some(i=>i.label==='they pay {money}'));
  const ds=await eventually(()=>v.languages.getDiagnostics(file),ds=>ds.some(d=>d.code==='undefined-step'&&d.range.start.line===4));
  const actions=await v.commands.executeCommand('vscode.executeCodeActionProvider',file,ds.find(d=>d.code==='undefined-step').range);
  assert.ok(actions.some(a=>a.title==='Copy bddr glue for this step'));
  assert.equal(await fs.readFile(file.fsPath,'utf8'),original);
  await replace(original); await doc.save();
  const md=v.Uri.joinPath(shop.uri,'features','wallet.feature.md');
  await fs.writeFile(md.fsPath,'# Feature: Wallet\n\n## Scenario: Receipt\n\n* Given a receipt was issued\n');
  const mdDoc=await v.workspace.openTextDocument(md);
  await v.window.showTextDocument(mdDoc);
  assert.equal((await v.commands.executeCommand('vscode.executeDefinitionProvider',md,new v.Position(4,14))).length,1);
  console.log('Passed: French unsaved overlay, matching diagnostics and glue quick fix, Markdown binding');

  const checkout=v.Uri.joinPath(orders.uri,'features','checkout.feature');
  const feature=await v.workspace.openTextDocument(checkout);
  const editor=await v.window.showTextDocument(feature);
  const outlineLinks=await v.commands.executeCommand('vscode.executeDefinitionProvider',checkout,new v.Position(5,15));
  assert.ok(outlineLinks.length);
  assert.equal(outlineLinks[0].originSelectionRange.end.character,feature.lineAt(5).text.length);
  const cp=await v.commands.executeCommand('vscode.executeCompletionItemProvider',checkout,new v.Position(2,23));
  assert.ok(cp.items.some(i=>i.label==='@dependsOn:login'));
  await explorer.refresh();
  const ctl=explorer.controller;
  const suite=ctl.items.get(path.join(orders.uri.fsPath,'bddr.config.ts'));
  await ctl.resolveHandler(suite);
  assert.deepEqual(children(suite).map(i=>i.label).sort(),['sg','uk']);
  const project=children(suite).find(i=>i.label==='sg');
  const featureItem=children(project).find(i=>i.label==='Checkout');
  const apple=children(featureItem).find(i=>i.label.includes('apple'));
  assert.ok(apple.description.includes('Example'));
  const cancel=new v.CancellationTokenSource();
  await explorer.execute(new v.TestRunRequest([apple]),cancel.token,false);
  const events=async()=> (await fs.readFile(path.join(orders.uri.fsPath,'reports/events.ndjson'),'utf8')).trim().split('\n').map(JSON.parse);
  const single=await events();
  const completed=single.filter(e=>e.type==='scenarioFinished');
  assert.equal(completed.length,3);
  assert.ok(completed.every(e=>e.scenarioId.endsWith('@sg')&&e.status==='passed'));
  assert.ok(single.some(e=>e.type==='log'&&e.attachment));
  await explorer.execute(new v.TestRunRequest([suite]),cancel.token,false);
  const all=await events();
  assert.equal(all.filter(e=>e.type==='scenarioFinished').length,18);
  assert.equal(all.at(-1).success,true);
  console.log('Passed: two workspace folders, exact project/outline selection + dependencies, 18 parallel-project outcomes');
  if(screen) {
    await v.commands.executeCommand('workbench.action.closePanel');
    await v.commands.executeCommand('workbench.view.extension.test');
    await screen.page.locator('.test-explorer').first().waitFor();
    const tree=screen.page.locator('.test-explorer');
    const open=async label=>{
      const node=tree.locator('.monaco-list-row').filter({hasText:label}).first();
      await node.waitFor();
      const twist=node.locator('.monaco-tl-twistie');
      if((await twist.getAttribute('class')).includes('collapsed')) await twist.click();
    };
    for(const label of [suite.label,'sg','Checkout'])await open(label);
    await tree.locator('.monaco-list-row').filter({hasText:'Buy apple'}).first().waitFor();
    await screen.shot('test-explorer');
    await v.commands.executeCommand('bddr.configure',checkout);
    const form=await screen.form();
    await form.locator('#name').fill('Checkout smoke');
    await form.locator('#projects').fill('sg, uk');
    await form.locator('#tags').fill('@checkout');
    await form.locator('#workers').fill('4');
    await form.locator('button[type=submit]').click();
    await form.locator('#status').getByText('Active configuration: Checkout smoke').waitFor();
    await form.locator('#preview').click();
    await eventually(()=>form.locator('#plan').textContent(),s=>s.includes('project mode: parallel')&&s.includes('workers=4'));
    await screen.shot('run-configuration');
    await v.commands.executeCommand('workbench.action.closeActiveEditor');
  }
  const featureFile = path.join(shop.uri.fsPath,'features','resilience-check.feature');
  const stepFile = path.join(shop.uri.fsPath,'steps','resilience-check.steps.ts');
  await fs.writeFile(featureFile, [
    'Feature: Retry and cancellation', '  @id:unstable @retry:1', '  Scenario: Retry checkout', '    Given a retry probe',
    '  @id:broken','  Scenario: Failed prerequisite','    Given a failed probe',
    '  @id:dependent @dependsOn:broken','  Scenario: Dependent checkout','    Given a retry probe',
    '  @id:slow','  Scenario: Cancel a long wait','    Given a long running probe'
  ].join('\n'));
  await fs.writeFile(stepFile,[
    "import { Given } from '@bddr/runtime';", "import { writeFileSync } from 'node:fs';",
    "import { setTimeout as wait } from 'node:timers/promises';",
    "Given('a retry probe', ({scenario}) => { if(scenario.attempt === 1) throw Error('first attempt'); });",
    "Given('a failed probe', () => { throw Error('fixture failure'); });",
    "Given('a long running probe', async ({signal}) => { writeFileSync('cancel-marker','ready'); await wait(30000,undefined,{signal}); });",
  ].join('\n'));
  await explorer.refresh();
  const shopSuite=ctl.items.get(path.join(shop.uri.fsPath,'bddr.config.ts'));
  await ctl.resolveHandler(shopSuite);
  const probes=children(shopSuite).find(i=>i.label==='Retry and cancellation');
  assert.ok(probes);
  const items=children(probes);
  await explorer.execute(new v.TestRunRequest(items.filter(i=>!i.label.includes('long wait'))),cancel.token,false);
  const report=path.join(shop.uri.fsPath,'reports/events.ndjson');
  const readEvents=async()=> (await fs.readFile(report,'utf8')).trim().split('\n').map(JSON.parse);
  const attempts=(await readEvents()).filter(e=>e.type==='scenarioFinished');
  assert.ok(attempts.some(e=>e.scenarioId==='unstable' && e.flaky && e.attempt===2));
  assert.ok(attempts.some(e=>e.scenarioId==='dependent' && e.status==='skipped' && /dependency/.test(e.reason)));
  const running=explorer.execute(new v.TestRunRequest(items.filter(i=>i.label.includes('long wait'))),cancel.token,false);
  await eventually(()=>fs.access(path.join(shop.uri.fsPath,'cancel-marker')).then(()=>true,()=>false),Boolean);
  cancel.cancel(); await running;
  assert.ok((await readEvents()).some(e=>e.type==='runFinished' && !e.success));
  cancel.dispose();
  console.log('Passed: retry, failed prerequisite, dependency skip and mid-step cancellation');
};
