const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');

test('waits for the extension editor before posting to a newly opened frame', async () => {
  const extensionOrigin = 'https://extension.test';
  const pageOrigin = 'https://host.test';
  let frameOrigin = pageOrigin;
  let frame;
  let toggle;
  let pageHost;
  let keyOptions;
  const listeners = new Map();
  const posts = [];
  let systemThemeChanged;
  const systemDark = {matches: false, addEventListener: (_, listener) => { systemThemeChanged = listener; }};
  const shadow = {append() {}, querySelectorAll: () => []};
  const context = {
    URL,
    AbortController,
    clearTimeout,
    setTimeout,
    document: {
      documentElement: {append(node) { pageHost = node; }},
      createElement(tag) {
        if (tag !== 'iframe') return {style: {}, attachShadow: () => shadow, remove() { this.removed = true; }};
        frame = {
          style: {}, addEventListener() {}, remove() { this.removed = true; },
          contentWindow: {
            postMessage(data, targetOrigin) {
              assert.equal(targetOrigin, frameOrigin, 'message posted before frame navigation completed');
              posts.push({data, targetOrigin});
            },
          },
        };
        return frame;
      },
    },
    window: {
      addEventListener(event, callback, options) {
        listeners.set(event, callback);
        if (event === 'keydown') keyOptions = options;
      },
      matchMedia: () => systemDark,
    },
    chrome: {
      runtime: {
        id: 'test-extension',
        getURL: path => extensionOrigin + path,
        sendMessage: async () => ({value: {zones: [], theme: 'system', side: 'right', verticalPosition: 'top', width: 360}}),
        onMessage: {addListener: callback => { toggle = callback; }},
      },
    },
  };
  await vm.runInNewContext(readFileSync('src/content.js', 'utf8'), context);

  const sender = {id: 'test-extension'};
  const command = () => toggle({type: 'toggle'}, sender, () => {});
  const ready = (origin, source = frame.contentWindow) => {
    listeners.get('message')({origin, source, data: 'kagenote-ready'});
  };

  command();
  assert.equal(frame.style.display, 'none');
  ready(pageOrigin);
  ready(extensionOrigin, {});
  assert.equal(posts.length, 0);

  const firstFrame = frame;
  command();
  assert.equal(firstFrame.removed, true);
  assert.equal(posts.length, 0, 'closing before readiness must not message the host document');

  command();
  assert.notEqual(frame, firstFrame);
  ready(extensionOrigin, firstFrame.contentWindow);
  assert.equal(frame.style.display, 'none');
  frameOrigin = extensionOrigin;
  ready(extensionOrigin);
  assert.equal(frame.style.display, 'block');
  assert.equal(frame.style.backdropFilter, 'blur(6px) contrast(32%) brightness(160%)');
  systemDark.matches = true;
  systemThemeChanged();
  assert.equal(frame.style.backdropFilter, 'blur(10px) contrast(55%)');
  assert.equal(frame.style.right, '0');
  assert.equal(frame.style.top, '0');
  toggle({type: 'settings-changed', settings: {
    zones: [], theme: 'system', side: 'left', verticalPosition: 'bottom', width: 360, chord: ['k', 'n'],
  }}, sender);
  assert.equal(frame.style.left, '0');
  assert.equal(frame.style.bottom, '0');
  assert.equal(frame.style.right, 'auto');
  assert.equal(frame.style.top, 'auto');
  assert.equal(frame.style.display, 'block');
  const visibility = posts.findLast(post => post.data.type === 'kagenote-visibility');
  assert.equal(visibility.data.visible, true);
  assert.equal(visibility.data.focus, true);
  function dialogState(data, origin = extensionOrigin) {
    listeners.get('message')({origin, source: frame.contentWindow, data});
  }
  dialogState('kagenote-dialog-open', pageOrigin);
  assert.notEqual(frame.style.width, '100vw');
  dialogState('kagenote-dialog-open');
  assert.equal(frame.style.width, '100vw');
  assert.equal(frame.style.height, '100vh');
  assert.equal(posts.at(-1).data.active, true);
  assert.equal(posts.at(-1).data.side, 'left');
  assert.equal(posts.at(-1).data.bottom, true);
  dialogState('kagenote-dialog-close');
  assert.equal(frame.style.width, 'min(360px,100vw)');
  assert.equal(frame.style.bottom, '0');
  assert.equal(frame.style.top, 'auto');
  assert.equal(posts.at(-1).data.active, false);
  command();
  assert.equal(posts.at(-1).data.type, 'kagenote-request-hide');
  assert(!frame.removed, 'wait for the editor to acknowledge the save before unloading');
  dialogState('kagenote-close');
  assert.equal(frame.removed, true);

  // Reloading the extension can leave page listeners and a live-looking runtime object behind.
  context.chrome.runtime.getURL = () => { throw Error('Extension context invalidated.'); };
  let intercepted = false;
  for (const key of ['k', 'n']) {
    listeners.get('keydown')({
      key, isTrusted: true, composedPath: () => [],
      preventDefault() { intercepted = true; },
    });
  }
  assert.equal(intercepted, false);
  assert.equal(pageHost.removed, true);
  assert.equal(keyOptions.signal.aborted, true);
});

test('ignores context invalidation while loading initial preferences', async () => {
  const errors = [];
  const context = {
    URL,
    chrome: {runtime: {
      id: 'test-extension',
      getURL: () => 'https://extension.test/',
      async sendMessage() { throw Error('Extension context invalidated.'); },
    }},
    console: {error: (...args) => errors.push(args)},
  };
  await vm.runInNewContext(readFileSync('src/content.js', 'utf8'), context);
  assert.deepEqual(errors, []);
});
