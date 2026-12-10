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
  let backdrop;
  const shadow = {
    append(node) { if (node !== frame) backdrop = node; },
    querySelectorAll: () => [],
  };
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
          style: {}, addEventListener() {}, focus() {}, remove() { this.removed = true; },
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
  assert.equal(backdrop.style.display, 'block');
  assert.equal(backdrop.style.backdropFilter, 'blur(6px) contrast(32%) brightness(160%)');
  systemDark.matches = true;
  systemThemeChanged();
  assert.equal(backdrop.style.backdropFilter, 'blur(10px) contrast(55%)');
  assert.equal(backdrop.style.right, '0');
  assert.equal(backdrop.style.top, '0');
  toggle({type: 'settings-changed', settings: {
    zones: [], theme: 'system', side: 'left', verticalPosition: 'bottom', width: 360, chord: ['k', 'n'],
  }}, sender);
  assert.equal(backdrop.style.left, '0');
  assert.equal(backdrop.style.bottom, '0');
  assert.equal(backdrop.style.right, 'auto');
  assert.equal(backdrop.style.top, 'auto');
  assert.equal(frame.style.display, 'block');
  const visibility = posts.findLast(post => post.data.type === 'kagenote-visibility');
  assert.equal(visibility.data.visible, true);
  assert.equal(visibility.data.focus, true);
  function dialogState(data, origin = extensionOrigin) {
    listeners.get('message')({origin, source: frame.contentWindow, data});
  }
  const closedClip = frame.style.clipPath;
  const backdropStyle = {...backdrop.style};
  const layout = posts.findLast(post => post.data.type === 'kagenote-panel-layout').data;
  const postCount = posts.length;
  assert.equal(layout.side, 'left');
  assert.equal(layout.bottom, true);
  assert.match(closedClip, /^inset\(calc\(100% \/ 3\) max\(0px, 100% - 360px\)/);
  assert.equal(backdrop.style.width, 'min(360px, 100%)');
  dialogState('kagenote-dialog-open', pageOrigin);
  assert.equal(frame.style.clipPath, closedClip);
  dialogState('kagenote-dialog-open');
  assert.equal(frame.style.clipPath, 'none');
  assert.equal(frame.style.width, '100%');
  assert.equal(frame.style.height, '100%');
  assert.deepEqual(backdrop.style, backdropStyle);
  dialogState('kagenote-dialog-close');
  assert.equal(frame.style.clipPath, closedClip);
  assert.equal(frame.style.width, '100%');
  assert.equal(frame.style.height, '100%');
  assert.deepEqual(backdrop.style, backdropStyle);
  assert.equal(posts.length, postCount, 'dialog changes should not reposition the editor');
  command();
  assert.equal(posts.at(-1).data.type, 'kagenote-request-hide');
  assert(!frame.removed, 'wait for the editor to acknowledge the save before unloading');
  dialogState('kagenote-close');
  assert.equal(frame.removed, true);
  assert.equal(backdrop.removed, true);

  // Autofill and password managers send key events without a key value (seen on login pages).
  assert.doesNotThrow(() => listeners.get('keyup')({}));
  assert.doesNotThrow(() => listeners.get('keydown')({isTrusted: true, composedPath: () => [], preventDefault() {}}));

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
