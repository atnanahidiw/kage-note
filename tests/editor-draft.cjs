const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');

async function verifyDraftAndClose(sessionAvailable) {
  const elements = new Map();
  function element(selector) {
    if (!elements.has(selector)) {
      elements.set(selector, {
        value: '', hidden: true, textContent: '', dataset: {},
        addEventListener(event, callback) { this[event] = callback; },
        showModal() { this.open = true; },
        close() { this.open = false; },
        focus() { this.focused = true; },
        select() {},
        setSelectionRange() {},
      });
    }
    return elements.get(selector);
  }
  let connected = false;
  let receive;
  let copies = [];
  const space = {id: 'one', title: 'Shodaime', revision: 0};
  const writes = [];
  const warnings = [];
  const keyListeners = [];
  const window = {addEventListener() {}};
  const parentMessages = [];
  const parent = {postMessage: data => parentMessages.push(data)};
  const context = vm.createContext({
    window, parent, URLSearchParams, MutationObserver: class { observe() {} }, location: {search: ''},
    navigator: {platform: 'MacIntel'},
    document: {
      documentElement: {classList: {toggle() {}}, style: {}},
      addEventListener(type, listener, capture) {
        if (type === 'keydown') keyListeners.push({listener, capture});
      },
      querySelectorAll: () => [],
      querySelector: selector => selector === 'dialog[open]' ? null : element(selector),
    },
    setInterval() {}, clearInterval() {}, setTimeout() {}, clearTimeout() {},
    console: {warn: (...args) => warnings.push(args)},
    chrome: {
      runtime: {
        onMessage: {addListener(listener) { receive = listener; }},
        async sendMessage(message) {
          if (message.op === 'settings') return {ok: true, value: {theme: 'system'}};
          if (!connected) return {ok: false, error: 'Choose or reconnect the folder in Options.'};
          if (message.op === 'list') return {ok: true, value: [space]};
          if (message.op === 'read') return {ok: true, value: {space, content: 'Saved note', hasFileCopies: copies.length > 0}};
          if (message.op === 'file-conflicts') return {ok: true, value: copies};
          if (message.op === 'save') {
            writes.push(message);
            return {ok: true, value: {space: {...space, revision: 1}, changed: true}};
          }
          if (message.op === 'view-state') {
            writes.push(message);
            if (!sessionAvailable) throw Error('The message port closed before a response was received.');
            return {ok: true};
          }
          writes.push(message);
          return {ok: true, value: [{...space, title: message.title}]};
        },
      },
      storage: {onChanged: {addListener() {}}},
    },
  });
  vm.runInContext(readFileSync('src/workspace-files.js', 'utf8'), context);
  vm.runInContext(readFileSync('src/note-input.js', 'utf8'), context);
  vm.runInContext(readFileSync('src/shortcuts.js', 'utf8'), context);
  vm.runInContext(readFileSync('src/editor.js', 'utf8'), context);
  await vm.runInContext('visible = true; load()', context);
  assert.equal(element('#connectFolder').hidden, false);
  assert.equal(element('#status').dataset.state, 'alert');
  assert.equal(element('#space').disabled, false);
  assert(!element('#text').readOnly);
  assert.equal(element('#fileConflicts').hidden, true);

  const titleButton = element('#space');
  const titleInput = element('#spaceName');
  titleButton.onclick();
  assert.equal(titleInput.focused, true);
  assert.equal(titleInput.hidden, false);
  assert.equal(titleButton.hidden, true);
  titleInput.value = 'Discard this title';
  titleInput.onkeydown({key: 'Escape', preventDefault() {}, stopPropagation() {}});
  assert.equal(titleInput.hidden, true);
  assert.equal(titleButton.textContent, 'Shodaime');

  titleButton.onclick();
  titleInput.value = 'My draft title';
  assert.equal(writes.length, 0);
  await titleInput.onblur();
  assert.equal(titleInput.hidden, true);
  assert.equal(titleButton.hidden, false);
  assert.equal(element('#space').textContent, 'My draft title');

  element('#text').value = 'My unsaved draft';
  element('#text').input();
  assert.equal(await vm.runInContext('save()', context), false);
  assert.equal(writes.length, 0);
  await vm.runInContext('closePanel()', context);
  assert(!parentMessages.includes('kagenote-close'));
  assert.equal(element('#text').readOnly, false);

  connected = true;
  await vm.runInContext('load()', context);
  assert.equal(element('#text').value, 'My unsaved draft');
  assert.equal(element('#remote').value, 'Saved note');
  assert.equal(element('#conflictDialog').open, true);
  assert.deepEqual(writes.map(write => write.op), ['rename']);
  element('#useRemote').onclick();
  assert.equal(element('#status').dataset.state, 'success');
  copies = [{kind: 'note', reviewed: true}];
  await vm.runInContext('read()', context);
  assert.equal(element('#fileConflicts').hidden, false);
  copies = [];
  await element('#menu').onclick();
  assert.equal(element('#fileConflicts').hidden, true);
  element('#menuDialog').close();
  connected = false;
  element('#text').value = 'Save after reconnect';
  element('#text').input();
  assert.equal(await vm.runInContext('save()', context), false);
  connected = true;
  receive({target: 'views', type: 'folder-reconnected'});
  assert.equal(await vm.runInContext('saving', context), true);
  assert.equal(writes.at(-1).content, 'Save after reconnect');
  await vm.runInContext('closePanel()', context);
  assert.equal(parentMessages.at(-1), 'kagenote-close');
  assert.equal(writes.at(-1).state.active, 'one');
  assert(!JSON.stringify(writes.at(-1)).includes('Saved note'));
  assert.deepEqual(warnings, []);
  vm.runInContext('move = direction => { globalThis.moved = direction; }', context);
  const shortcut = keyListeners.find(entry => entry.capture).listener;
  const event = {
    key: 'ArrowRight', altKey: true, target: {isContentEditable: true},
    preventDefault() { this.prevented = true; }, stopPropagation() {},
  };
  shortcut(event);
  assert.equal(context.moved, 1);
  assert.equal(event.prevented, true);
  context.moved = 0;
  shortcut({...event, altKey: false, prevented: false});
  assert.equal(context.moved, 0);
  shortcut({...event, key: 'ArrowLeft', altKey: false, target: {}});
  assert.equal(context.moved, -1);
}

test('editor preserves drafts and closes with session storage available', () => verifyDraftAndClose(true));
test('editor closes when optional view-state messaging fails', () => verifyDraftAndClose(false));
