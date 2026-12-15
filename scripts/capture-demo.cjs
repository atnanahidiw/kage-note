// Records the website demo: summon the panel, write, preview, dismiss.
// Run with Playwright installed: node scripts/capture-demo.cjs [browser executable]
// Writes web/demo/demo.mp4 and web/demo/demo.webm (needs ffmpeg on PATH; Playwright or playwright-core).
let chromium;
try { ({chromium} = require('playwright')); } catch { ({chromium} = require('playwright-core')); }
const {mkdtemp, mkdir, readdir, rm, writeFile} = require('node:fs/promises');
const {execFileSync} = require('node:child_process');
const {tmpdir} = require('node:os');
const {resolve, join} = require('node:path');
const http = require('node:http');

const root = resolve(__dirname, '..');
const out = join(root, 'web', 'demo');
const browser = process.argv[2];
const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
const keyLabel = modifier === 'Meta' ? '⌘ /' : 'Ctrl /';
const size = {width: 1280, height: 800};

// Same host page as the store screenshots, plus a keycap toast so viewers see the shortcut.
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
#key { position: fixed; left: 7%; bottom: 48px; padding: 10px 18px; border-radius: 10px; background: #0e0d0ce6; color: #ede4cf;
  font: 600 22px/1 system-ui, sans-serif; letter-spacing: .04em; box-shadow: 0 10px 30px -10px #0008;
  opacity: 0; transform: translateY(8px); transition: opacity .25s, transform .25s }
#key.on { opacity: 1; transform: none }
#key span { color: #d7263d; margin-right: 10px; font-weight: 500 }
</style><body><header><strong>KageNote</strong><span>Summon &nbsp; · &nbsp; Write &nbsp; · &nbsp; Vanish</span></header>
<main><small>KAGE · THE SHADOW</small><h1>Your loyal retainer in the shadows.</h1>
<p>Always ready to answer your summons whenever you need to jot something down.</p>
<div class="line"></div><p>Press ${keyLabel}, and it steps out of the shadow. Look away, and it is gone, your words kept safe in a folder of your choosing.</p></main>
<div id="key"></div></body></html>`;

async function main() {
  const profile = await mkdtemp(join(tmpdir(), 'kagenote-demo-'));
  const frames = join(profile, 'frames');
  await mkdir(frames);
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
    context = await chromium.launchPersistentContext(join(profile, 'user'), {
      ...(browser ? {executablePath: browser} : {}),
      headless: true,
      viewport: size,
      deviceScaleFactor: 1,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', {timeout: 15000});
    const origin = worker.url().slice(0, worker.url().indexOf('/src/'));

    // Appoint a browser-local folder, as the store screenshots do.
    const options = await context.newPage();
    await options.goto(origin + '/src/options.html');
    await options.evaluate(async () => {
      await put(await navigator.storage.getDirectory());
      await chrome.storage.local.set({settings: {theme: 'light', zones: [], width: 420}});
    });
    await options.evaluate(async () => { folderHandle = await get(); await showFolder(); });
    await options.locator('#folder').filter({hasText: 'Connected'}).waitFor();

    const page = await context.newPage();
    await options.close(); // its (unused) recording is discarded below
    await page.goto('http://127.0.0.1:' + server.address().port);

    // Record through the DevTools screencast (no Playwright ffmpeg download needed).
    const cdp = await context.newCDPSession(page);
    const shots = [];
    cdp.on('Page.screencastFrame', ({data, metadata, sessionId}) => {
      shots.push({data, t: metadata.timestamp});
      cdp.send('Page.screencastFrameAck', {sessionId}).catch(() => {});
    });
    await cdp.send('Page.startScreencast', {format: 'png', maxWidth: size.width, maxHeight: size.height, everyNthFrame: 1});
    const toast = (text) => page.evaluate(([label, t]) => {
      const key = document.getElementById('key');
      key.innerHTML = '<span>' + t + '</span>' + label;
      key.classList.add('on');
      setTimeout(() => key.classList.remove('on'), 1100);
    }, [keyLabel, text]);
    await page.waitForTimeout(1200);

    // Summon.
    await toast('Summon');
    await page.waitForTimeout(350);
    await page.keyboard.press(`${modifier}+/`);
    let editor;
    for (let attempt = 0; attempt < 100 && !editor; attempt++) {
      editor = page.frames().find(frame => frame.url() === origin + '/src/editor.html');
      if (!editor) await page.waitForTimeout(100);
    }
    if (!editor) throw Error('The KageNote panel did not open.');
    await editor.locator('#status').filter({hasText: 'Saved'}).waitFor({timeout: 10000});
    await page.waitForTimeout(900);

    // Write a line at the top of the note.
    await editor.locator('.cm-content').click();
    await page.keyboard.press(`${modifier}+ArrowUp`);
    await page.keyboard.type('- [ ] Remember this page\n', {delay: 70});
    await editor.locator('#status').filter({hasText: 'Saved'}).waitFor({timeout: 10000});
    await page.waitForTimeout(800);

    // Preview, and unfold "Today's orders".
    await editor.locator('#preview').click();
    await page.waitForTimeout(700);
    await editor.locator('#render .heading-toggle[aria-expanded="false"]').first().click().catch(() => {});
    await page.waitForTimeout(1600);

    // Dismiss: the retainer bows out, the page is as it was.
    await editor.locator('#preview').click();
    await page.waitForTimeout(400);
    await toast('Dismiss');
    await page.waitForTimeout(350);
    await page.keyboard.press(`${modifier}+/`);
    await page.waitForTimeout(1600);

    await cdp.send('Page.stopScreencast');
    await context.close();
    context = null;

    // Frames arrive only when the page repaints; hold each one until the next (concat demuxer durations).
    if (shots.length < 2) throw Error('The screencast captured no frames.');
    let list = '';
    for (let i = 0; i < shots.length; i++) {
      const file = join(frames, String(i).padStart(5, '0') + '.png');
      await writeFile(file, Buffer.from(shots[i].data, 'base64'));
      const duration = i + 1 < shots.length ? shots[i + 1].t - shots[i].t : 1.2;
      list += `file '${file}'\nduration ${Math.max(duration, 0.001).toFixed(3)}\n`;
    }
    list += `file '${join(frames, String(shots.length - 1).padStart(5, '0') + '.png')}'\n`; // concat needs the last frame twice
    const source = join(profile, 'frames.txt');
    await writeFile(source, list);

    // Encode for the web at a constant 30 fps: WebM (VP9) first in <source> order, MP4 (H.264) as the fallback. No audio.
    await mkdir(out, {recursive: true});
    const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', source, '-an', '-vf', 'fps=30,scale=1280:-2', ...args]);
    ff(['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', join(out, 'demo.webm')]);
    ff(['-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, 'demo.mp4')]);
    for (const name of await readdir(out)) console.log('Wrote web/demo/' + name);
  } finally {
    if (context) await context.close();
    await new Promise(resolve => server.close(resolve));
    await rm(profile, {recursive: true, force: true});
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
