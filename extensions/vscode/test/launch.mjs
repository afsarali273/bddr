// VSCODE_EXECUTABLE points to the VS Code binary (or its bin/code CLI).
import { spawn } from 'node:child_process';
import { cp, mkdtemp, mkdir, rm, symlink, writeFile, realpath, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const extension = fileURLToPath(new URL('../', import.meta.url));
const repo = fileURLToPath(new URL('../../../', import.meta.url));
const scratch = await realpath(await mkdtemp(join(tmpdir(), 'bddr-vscode-')));
try {
  const project = join(scratch, 'project with spaces');
  await mkdir(project);
  await writeFile(join(project, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  for (const name of ['features', 'steps', 'data', 'bddr.config.ts']) {
    await cp(join(repo, 'examples/basic', name), join(project, name), { recursive: true });
  }
  await symlink(join(repo, 'node_modules'), join(project, 'node_modules'), 'junction');
  const second = join(scratch, 'order workflows');
  await mkdir(second);
  for (const name of ['features','steps']) await cp(join(repo,'examples/orchestration',name),join(second,name),{recursive:true});
  await cp(join(project,'package.json'),join(second,'package.json'));
  await symlink(join(repo,'node_modules'),join(second,'node_modules'),'junction');
  const config = (await readFile(join(repo,'examples/orchestration/bddr.config.ts'),'utf8')).replace('workers: 4,',
    "workers: 4, projectMode: 'parallel', projects: [{ name: 'sg' }, { name: 'uk' }],");
  await writeFile(join(second,'bddr.config.ts'),config);
  const workspace = join(scratch,'Shop.code-workspace');
  await writeFile(workspace, JSON.stringify({ folders:[{name:'Shop',path:project},{name:'Order workflows',path:second}],
    settings:{'workbench.startupEditor':'none','workbench.colorTheme':'Default Dark Modern','telemetry.telemetryLevel':'off',
      'chat.disableAIFeatures':true,'workbench.secondarySideBar.defaultVisibility':'hidden','editor.minimap.enabled':false} }));
  if (process.env.BDDR_CUCUMBER_EXTENSION) {
    await cp(process.env.BDDR_CUCUMBER_EXTENSION,join(scratch,'extensions','cucumberopen.cucumber-official'),{recursive:true});
  }
  const userDir = join(scratch,'user');
  const capture = process.env.BDDR_SCREENSHOTS;
  const child = spawn(process.env.VSCODE_EXECUTABLE || 'code', [
    ...(capture ? ['--remote-debugging-address=127.0.0.1','--remote-debugging-port=0'] : []),
    '--user-data-dir', userDir, '--extensions-dir', join(scratch, 'extensions'),
    '--disable-workspace-trust', '--disable-updates', '--skip-welcome', '--skip-release-notes',
    '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + join(extension, 'test', 'host.cjs'), workspace,
  ], { stdio: 'inherit',env:{ ...process.env,BDDR_HOST_USER_DIR:userDir } });
  process.exitCode = await new Promise((done, fail) => {
    child.once('error', fail);
    child.once('exit', code => done(code ?? 1));
  });
} finally {
  await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
}
