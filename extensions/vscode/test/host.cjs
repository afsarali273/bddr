const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const v = require('vscode');

function until(subscribe, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { listener.dispose(); reject(Error('Timed out waiting for ' + name)); }, 30000);
    const listener = subscribe(value => { clearTimeout(timer); listener.dispose(); resolve(value); });
  });
}

exports.run = async function () {
  const root = v.workspace.workspaceFolders[0].uri.fsPath;
  const extension = v.extensions.getExtension('bddr.bddr-vscode');
  const {explorer} = await extension.activate();
  const screen = await require("./screens.cjs").captureHost();
  if (screen) {
    await v.commands.executeCommand('workbench.action.quickOpen','>Extensions: Install from VSIX');
    await screen.shot('install-vsix');
    await v.commands.executeCommand('workbench.action.closeQuickOpen');
  }
  const uri = v.Uri.file(path.join(root, 'features', 'checkout.feature'));
  const doc = await v.workspace.openTextDocument(uri);
  const editor = await v.window.showTextDocument(doc);
  await v.languages.setTextDocumentLanguage(doc,(await v.languages.getLanguages()).includes('cucumber') ? 'cucumber' : 'plaintext');
  await v.commands.executeCommand('bddr.useGherkin',uri);
  for(let i=0;i<50 && (await v.workspace.openTextDocument(uri)).languageId!=='gherkin';i++) await new Promise(r=>setTimeout(r,100));

  assert.equal((await v.workspace.openTextDocument(uri)).languageId,'gherkin');
  assert.equal(v.workspace.getConfiguration('files',uri).get('associations')[root.replaceAll('\\','/')+'/**/*.feature'],'gherkin');
  console.log('Passed: bddr language mode replaces competing Cucumber document validation');
  const cursor = new v.Position(5, 12);
  editor.selection = new v.Selection(cursor, cursor);
  const targets = await v.commands.executeCommand('vscode.executeDefinitionProvider', uri, cursor);
  assert.equal(targets[0].originSelectionRange.start.character,4);
  assert.equal(targets[0].originSelectionRange.end.character,doc.lineAt(5).text.length);
  const refs = targets.map(t=>({uri:t.targetUri ?? t.uri,range:t.targetSelectionRange ?? t.range}));
  assert.equal(refs.length, 1);
  assert.match(refs[0].uri.fsPath, /checkout\.steps\.ts$/);
  assert.match(fs.readFileSync(refs[0].uri.fsPath, 'utf8').split('\n')[refs[0].range.start.line], /@When\('they pay/);
  const steps = await v.commands.executeCommand('vscode.executeCompletionItemProvider', uri, new v.Position(5, 9));
  assert.ok(steps.items.some(i => i.label === 'they pay {money}'));
  const tags = await v.commands.executeCommand('vscode.executeCompletionItemProvider', uri, new v.Position(0, 1));
  assert.ok(tags.items.some(i => i.label === '@requires:setup.feature'));
  assert.ok(!tags.items.some(i => i.label === '@repeat:3'));
  const lenses = await v.commands.executeCommand('vscode.executeCodeLensProvider', uri);
  assert.ok(lenses.some(l => l.command?.command === 'bddr.runAtCursor'));
  console.log('Passed: activation, tag and step suggestions, decorator navigation, CodeLens');
  if (screen) { await v.commands.executeCommand('workbench.action.closeSidebar'); await screen.shot('feature-editor');
    const icon=await screen.page.locator('.tab.active .file-icon').first().evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
    assert.ok(icon.includes('feature-dark.svg'),'Active feature tab should use the bddr file icon');
    await screen.page.keyboard.down(process.platform==='darwin' ? 'Meta' : 'Control');
    try {
      await screen.page.locator('.view-line').filter({hasText:'When they pay 7.50'}).hover({position:{x:85,y:9}});
      await screen.shot('step-navigation');

    } finally { await screen.page.keyboard.up(process.platform==='darwin' ? 'Meta' : 'Control'); }
  }

  for (const [command, expected] of [['bddr.runAtCursor', 1], ['bddr.runFeature', 1], ['bddr.runSuite', 13]]) {
    const ended = until(done => v.tasks.onDidEndTaskProcess(e => {
      if (e.execution.task.source === 'bddr') done(e.exitCode);
    }), command);
    await v.commands.executeCommand(command);
    assert.equal(await ended, 0);
    const events = fs.readFileSync(path.join(root, 'reports/events.ndjson'), 'utf8').trim().split('\n').map(s => JSON.parse(s));
    const ran = events.filter(e => e.type === 'scenarioFinished');
    assert.equal(ran.length, expected);
    if (expected === 1) assert.match(ran[0].scenarioId, /pay-for-a-basket/);
    console.log('Passed:', command, ran.length, 'scenario(s)');
  }

  const glue = refs[0].uri;
  const bodyLine = fs.readFileSync(glue.fsPath, 'utf8').split('\n').findIndex(s => s.includes('this.wallet.pay(cents)'));
  const breakpoint = new v.SourceBreakpoint(new v.Location(glue, new v.Position(bodyLine, 0)));
  v.debug.addBreakpoints([breakpoint]);
  let stopped = false;
  const tracker = v.debug.registerDebugAdapterTrackerFactory('*', {
    createDebugAdapterTracker(session) {
      return { async onDidSendMessage(msg) {
        if (msg.type !== 'event' || msg.event !== 'stopped') return;
        try {
          const trace = await session.customRequest('stackTrace', { threadId: msg.body.threadId });
          stopped ||= trace.stackFrames.some(f => f.source?.path && fs.existsSync(f.source.path) && fs.realpathSync(f.source.path) === fs.realpathSync(glue.fsPath) && f.line === bodyLine + 1);
          if (stopped && screen) { await v.commands.executeCommand('workbench.action.closePanel'); await screen.shot('glue-breakpoint'); }
        } finally { await session.customRequest('continue', { threadId: msg.body.threadId }); }
      }};
    },
  });
  try {
    const ended = until(done => v.debug.onDidTerminateDebugSession(s => { if (s.name === 'bddr') done(); }), 'debug exit');
    await v.commands.executeCommand('bddr.debugAtCursor');
    await ended;
    assert.ok(stopped, 'Node debugger must stop at the original TypeScript glue line');
    console.log('Passed: TypeScript breakpoint from scenario step');
  } finally { tracker.dispose(); v.debug.removeBreakpoints([breakpoint]); }
  try { await require('./workflows.cjs').run(explorer,screen); } finally { await screen?.close(); }
};
