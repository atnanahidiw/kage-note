const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

const source = readFileSync('src/editor.js', 'utf8');
const initialize = source.slice(source.indexOf('async function initializeView()'), source.indexOf('async function move('));

test('opening uses the configured workspace or the last workspace', async () => {
  for (const [setting, expectedIndex, expectedId] of [['3', 3, null], ['last', 0, 'saved-id']]) {
    let loaded = false;
    const context = vm.createContext({
      rememberedId: null, current: 0, positions: new Map(),
      optionalViewState: async () => ({active: 'saved-id', positions: [], preview: false}),
      rpc: async () => ({startupWorkspace: setting}),
      setPreview() {}, message(error) { throw error; },
      async load() { loaded = true; },
    });
    vm.runInContext(initialize, context);
    await context.initializeView();
    assert.equal(context.current, expectedIndex);
    assert.equal(context.rememberedId, expectedId);
    assert(loaded);
  }
});
