const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '../src/options.js'), 'utf8');
const showFolder = source.slice(source.indexOf('async function showFolder('), source.indexOf("$('#choose').onclick"));
const reconnectFolder = source.slice(source.indexOf('reconnect.onclick'), source.indexOf("window.addEventListener('focus'"));

test('folder status reflects current read/write permission', async () => {
  const element = {};
  const calls = [];
  const reconnect = {};
  const context = vm.createContext({
    folderHandle: null, hasDirectoryPicker: true, reconnect, $: () => element,
    chrome: {runtime: {sendMessage: async message => { calls.push(message); return {ok: true}; }}},
  });
  vm.runInContext(showFolder, context);
  vm.runInContext(reconnectFolder, context);
  await context.showFolder();
  assert.equal(element.textContent, 'No folder selected.');
  assert.equal(reconnect.disabled, true);
  for (const permission of ['granted', 'prompt', 'denied']) {
    context.folderHandle = {name: 'Notes', queryPermission: async options => {
      assert.equal(options.mode, 'readwrite');
      return permission;
    }};
    await context.showFolder();
    assert.equal(element.textContent, permission === 'granted'
      ? 'Connected: Notes'
      : 'Not connected: Notes. Reconnect the folder to save notes.');
  }
  assert.equal(calls.length, 1);
  let requested = false;
  context.folderHandle.requestPermission = options => {
    assert.equal(options.mode, 'readwrite');
    requested = true;
    context.folderHandle.queryPermission = async () => 'granted';
    return Promise.resolve('granted');
  };
  const attempt = reconnect.onclick();
  assert.equal(requested, true);
  await attempt;
  assert.equal(calls.at(-1).reconnected, true);
  assert.equal(element.textContent, 'Connected: Notes');

  context.chrome.runtime.sendMessage = async () => ({ok: false, error: 'The notes folder is unavailable.'});
  await reconnect.onclick();
  assert.equal(element.textContent, 'The notes folder is unavailable.');
});
