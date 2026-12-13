// Run with Playwright installed: node scripts/capture-screenshots.cjs [browser executable]
// Writes the store screenshots into webstore/.
const {chromium} = require('playwright');
const {mkdtemp, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {resolve, join} = require('node:path');
const http = require('node:http');

const root = resolve(__dirname, '..');
const out = join(root, 'webstore');
const profile = process.argv[3];
const browser = process.argv[2];
const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
const panelShortcut = modifier === 'Meta' ? '⌘+/' : 'Ctrl+/';
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>KageNote</title><style>
* { box-sizing: border-box }
body { margin: 0; background: #f3f1ec; color: #272c2c; font-family: system-ui, sans-serif }
header { padding: 26px 7%; border-bottom: 1px solid #dadbd3; display: flex; justify-content: space-between }
main { padding: 65px 7%; max-width: 780px }
h1 { font: 400 48px/1.1 Georgia, serif }
p { font-size: 17px; line-height: 1.7; color: #515d59 }
small { letter-spacing: .16em; font-weight: 650; color: #52665e }
.line { height: 1px; background: #d6d9d0; margin: 40px 0 }
</style><body><header><strong>KageNote</strong><span>Summon &nbsp; · &nbsp; Write &nbsp; · &nbsp; Vanish</span></header>
<main><small>KAGE · THE SHADOW</small><h1>Your loyal retainer in the shadows.</h1>
<p>Always ready to answer your summons whenever you need to jot something down.</p>
<div class="line"></div><p>Press ${panelShortcut}, and it steps out of the shadow. Look away, and it is gone, your words kept safe in a folder of your choosing.</p></main></body></html>`;

async function main() {
  const temporaryProfile = profile || await mkdtemp(join(tmpdir(), 'kagenote-store-'));
  const server = http.createServer((request, response) => {
    response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
    response.end(html);
  });
  let context;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    context = await chromium.launchPersistentContext(temporaryProfile, {
      ...(browser ? {executablePath: browser} : {}),
      headless: true,
      viewport: {width: 1280, height: 800},
      deviceScaleFactor: 1,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', {timeout: 15000});
    const origin = worker.url().slice(0, worker.url().indexOf('/src/'));
    const options = await context.newPage();
    await options.goto(origin + '/src/options.html');
    await options.evaluate(async () => {
      await put(await navigator.storage.getDirectory());
      await chrome.storage.local.set({settings: {theme: 'light', zones: [], width: 420}});
    });
    await options.evaluate(async () => {
      folderHandle = await get();
      await showFolder();
    });
    await options.locator('#folder').filter({hasText: 'Connected'}).waitFor();
    await options.screenshot({path: join(out, 'screenshot-options.png')});

    const page = await context.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForTimeout(500);
    await page.keyboard.press(`${modifier}+/`);
    let editor;
    for (let attempt = 0; attempt < 100; attempt++) {
      editor = page.frames().find(frame => frame.url() === origin + '/src/editor.html');
      if (editor) break;
      await page.waitForTimeout(100);
    }
    if (!editor) throw Error('The KageNote panel did not open.');
    await editor.locator('#status').filter({hasText: 'Saved'}).waitFor({timeout: 10000});
    await page.screenshot({path: join(out, 'screenshot-editor.png')});
    await editor.locator('#preview').click();
    // Unfold "Today's orders" so the preview shows the task list, haiku and table.
    await editor.locator('#render .heading-toggle[aria-expanded="false"]').first().click();
    await page.screenshot({path: join(out, 'screenshot-preview.png')});
    await options.evaluate(async () => {
      await chrome.storage.local.set({settings: {theme: 'dark', zones: [], width: 420}});
    });
    await editor.waitForFunction(() => document.documentElement.style.colorScheme === 'dark');
    await page.screenshot({path: join(out, 'screenshot-dark-preview.png')});

    // Create a real revision in the isolated sample folder for the History view.
    await editor.locator('#preview').click();
    await editor.locator('.cm-content').fill('# Today\'s orders\n\nThe retainer keeps every word, and remembers every version.\n');
    // The status already reads "Saved" from the first load; wait for this edit's own save.
    await editor.locator('#status').filter({hasNotText: 'Saved'}).waitFor({timeout: 10000}).catch(() => {});
    await editor.locator('#status').filter({hasText: 'Saved'}).waitFor({timeout: 10000});
    await editor.locator('#menu').click();
    await editor.locator('#history').click();
    await editor.locator('#historyDialog[open]').waitFor();
    await editor.locator('#revisions button').first().waitFor();
    await editor.locator('#menuDialog').waitFor({state: 'hidden'}).catch(() => {});
    await page.waitForTimeout(400); // let the dialog swap finish painting
    await page.screenshot({path: join(out, 'screenshot-history.png')});
    console.log('Created screenshots in webstore/.');
  } finally {
    if (context) await context.close();
    await new Promise(resolve => server.close(resolve));
    if (!profile) await rm(temporaryProfile, {recursive: true, force: true});
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
