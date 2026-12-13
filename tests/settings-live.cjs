const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');

test('saves independent settings changes and sends the latest layout to open tabs', async () => {
  const messages = [];
  const broadcasts = [];
  let change;
  let settings = {theme: 'dark'};
  const extensionURL = path => 'chrome-extension://kagenote/' + path;
  const chrome = {
    runtime: {
      id: 'kagenote',
      getURL: extensionURL,
      onMessage: {addListener: listener => messages.push(listener)},
      onInstalled: {addListener() {}},
    },
    storage: {
      onChanged: {addListener: listener => { change = listener; }},
      local: {
        get: async () => ({settings}),
        async set(next) {
          settings = next.settings;
          change({settings: {newValue: settings}}, 'local');
        },
      },
    },
    tabs: {
      query: async () => [{id: 7}],
      sendMessage: async (id, message) => broadcasts.push({id, message}),
    },
    action: {onClicked: {addListener() {}}},
    commands: {onCommand: {addListener() {}}},
  };
  vm.runInNewContext(readFileSync('src/background.js', 'utf8').replace(/^importScripts\((.*)\);/m, (_, scripts) => [...scripts.matchAll(/'([^']+)'/g)].map(([, file]) => readFileSync('src/' + file, 'utf8')).join('\n;\n')), {chrome, console});
  const sender = {id: chrome.runtime.id, url: extensionURL('src/options.html')};
  function save(name, value) {
    return new Promise(resolve => {
      const message = {target: 'worker', op: 'update-setting', name, value};
      for (const listener of messages) listener(message, sender, resolve);
    });
  }

  const updates = await Promise.all([save('side', 'left'), save('verticalPosition', 'bottom')]);
  assert(updates.every(update => update.ok));
  assert.deepEqual({...settings}, {theme: 'dark', side: 'left', verticalPosition: 'bottom'});
  assert.equal(broadcasts.at(-1).id, 7);
  assert.equal(broadcasts.at(-1).message.settings.side, 'left');
  assert.equal(broadcasts.at(-1).message.settings.verticalPosition, 'bottom');
  assert.equal(broadcasts.at(-1).message.settings.theme, 'dark');
  assert.deepEqual(Array.from(broadcasts.at(-1).message.settings.zones), ['top-center']);
  assert.equal(broadcasts.at(-1).message.settings.startupWorkspace, 'last');
  assert((await save('startupWorkspace', '3')).ok);
  assert.equal(settings.startupWorkspace, '3');
  assert.equal((await save('startupWorkspace', '5')).ok, false);

  function toggleEdge(sender) {
    return new Promise(resolve => {
      const message = {target: 'worker', op: 'toggle-edge'};
      for (const listener of messages) listener(message, sender, resolve);
    });
  }
  const page = {id: chrome.runtime.id, tab: {id: 7}};
  const editor = {id: chrome.runtime.id, url: extensionURL('src/editor.html')};
  const edgeUpdates = await Promise.all([toggleEdge(page), toggleEdge(editor), save('side', 'right')]);
  assert(edgeUpdates.every(update => update.ok));
  assert.equal(settings.edgeEnabled, true);
  assert.equal(settings.side, 'right');
  assert.equal((await toggleEdge(editor)).ok, true);
  assert.equal(broadcasts.at(-1).message.settings.edgeEnabled, false);
});
