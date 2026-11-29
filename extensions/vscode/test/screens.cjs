const { chromium } = require('playwright-core');
const fs = require('node:fs/promises');
const path = require('node:path');
const delay = ms => new Promise(r => setTimeout(r,ms));
exports.captureHost = async function () {
  const dir = process.env.BDDR_SCREENSHOTS;
  if (!dir) return;
  await fs.mkdir(dir,{recursive:true});
  const [port] = (await fs.readFile(path.join(process.env.BDDR_HOST_USER_DIR,'DevToolsActivePort'),'utf8')).split('\n');
  const browser = await chromium.connectOverCDP('http://127.0.0.1:'+port);
  const pages = browser.contexts().flatMap(c=>c.pages());
  const page = pages.find(p=>p.url().includes('workbench.html'));
  if (!page) throw Error('Isolated VS Code workbench target missing');
  page.setDefaultTimeout(10000);
  await page.setViewportSize({width:1420,height:900});
  return { page, async shot(name) {
    await delay(500);
    await page.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
    console.log('Captured '+name);
  }, async form() {
    for(let i=0;i<80;i++) {
      for(const f of page.frames()) if(await f.locator('#projects').count()) return f;
      await delay(100);
    }
    throw Error('Run configuration form did not appear');
  }, close:()=>browser.close() };
};
