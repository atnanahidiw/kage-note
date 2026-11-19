const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '../src/options.js'), 'utf8');
const showFolder = source.slice(source.indexOf('async function showFolder()'), source.indexOf("$('#choose').onclick"));

test('folder status reflects current read/write permission', async () => {
  const element = {};
  let handle = null;
  const context = vm.createContext({get: async () => handle, $: () => element});
  vm.runInContext(showFolder, context);
  await context.showFolder();
  assert.equal(element.textContent, 'No folder selected.');
  for (const permission of ['granted', 'prompt', 'denied']) {
    handle = {name: 'Notes', queryPermission: async options => {
      assert.equal(options.mode, 'readwrite');
      return permission;
    }};
    await context.showFolder();
    assert.equal(element.textContent, permission === 'granted'
      ? 'Connected: Notes'
      : 'Not connected: Notes. Reconnect the folder to save notes.');
  }
});
