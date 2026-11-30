const fs = require('fs'), vm = require('vm'), assert = require('assert'), {webcrypto} = require('crypto');

// In-memory folder that throws NotFoundError like the File System Access API.
const store = new Map();
const notFound = () => { const e = new Error('A requested file or directory could not be found at the time an operation was processed.'); e.name = 'NotFoundError'; return e; };
const dir = {
  async *keys() { yield* store.keys(); },
  async getFileHandle(name, opts) {
    if (!store.has(name) && !opts?.create) throw notFound();
    return {
      async getFile() { return {text: async () => store.get(name), arrayBuffer: async () => Uint8Array.from(Buffer.from(store.get(name))).buffer}; },
      async createWritable() { return {async write(v) { this.value = v; }, async close() { store.set(name, typeof this.value === 'string' ? this.value : Buffer.from(this.value).toString()); }, async abort() {}}; },
    };
  },
  async removeEntry(name) { store.delete(name); },
};
const chrome = {runtime: {getURL: path => 'chrome-extension://test/' + path, onMessage: {addListener() {}}, onInstalled: {addListener() {}}, sendMessage: async () => {}},
  action: {onClicked: {addListener() {}}}, commands: {onCommand: {addListener() {}}},
  storage: {onChanged: {addListener() {}}, local: {get: async () => ({})}}};
const fetch = async () => ({ok: true, text: async () => '# Starter'});
const context = vm.createContext({chrome, crypto: webcrypto, TextEncoder, console, fetch});
vm.runInContext(fs.readFileSync('src/background.js', 'utf8').replace(/^importScripts\((.*)\);/m, (_, scripts) =>
  [...scripts.matchAll(/'([^']+)'/g)].map(([, file]) => fs.readFileSync('src/' + file, 'utf8')).join('\n;\n')), context);

(async () => {
  const metadata = {version: 1, position: 0, stem: '1 Shodaime', space: {id: 'a', title: 'Shodaime', revision: 2, headHash: 'abc'},
    history: [], detachedHistory: []};
  store.set('.1 Shodaime.workspace.json', JSON.stringify(metadata));
  Object.assign(context, {dir, metadata});

  // Deleted outside KageNote: reads as empty (external edit), writes nothing, and the next save recreates it.
  const snap = await vm.runInContext('snapshot(dir, metadata)', context);
  assert.equal(snap.content, '');
  assert.equal(snap.external, true);
  assert(!store.has('1 Shodaime.md'), 'reading must not create the note');

  // Offloaded by iCloud: never treated as empty.
  store.set('.1 Shodaime.md.icloud', '');
  await assert.rejects(vm.runInContext('snapshot(dir, metadata)', context), /stored only in iCloud/);
  assert(!store.has('1 Shodaime.md'));

  // Raw browser errors become actionable text.
  context.err = notFound();
  assert.match(vm.runInContext('errorMessage(err)', context), /could not be found\. If you moved or renamed the folder/);
  context.err = Object.assign(new Error('x'), {name: 'NotReadableError'});
  assert.match(vm.runInContext('errorMessage(err)', context), /could not be read/);
  context.err = new Error('Plain message');
  assert.equal(vm.runInContext('errorMessage(err)', context), 'Plain message');
  // Hand-renamed with the number prefix: only the note ("Nidaime.md" -> "2 Nidaime.md").
  store.clear();
  const old = (position, title) => ({version: 1, position, stem: title, space: {id: title, title, revision: 0}, history: [], detachedHistory: []});
  store.set('.Nidaime.workspace.json', JSON.stringify(old(1, 'Nidaime')));
  store.set('2 Nidaime.md', 'second');
  // Both note and metadata renamed ("Sandaime" -> "3 Sandaime"), stem inside still old.
  store.set('.3 Sandaime.workspace.json', JSON.stringify(old(2, 'Sandaime')));
  store.set('3 Sandaime.md', 'third');
  // Only the metadata renamed: it goes back beside its note and the normal migration moves both.
  store.set('.4 Yondaime.workspace.json', JSON.stringify(old(3, 'Yondaime')));
  store.set('Yondaime.md', 'fourth');
  const opened = await vm.runInContext('openWorkspaces(dir)', context);
  assert.equal(opened[1].stem, '2 Nidaime');
  assert.equal(store.get('2 Nidaime.md'), 'second');
  assert(!store.has('.Nidaime.workspace.json') && store.has('.2 Nidaime.workspace.json'));
  assert(!store.has('2 Nidaime (2).md'));
  assert.equal(opened[2].stem, '3 Sandaime');
  assert.equal(store.get('3 Sandaime.md'), 'third');
  assert.equal(JSON.parse(store.get('.3 Sandaime.workspace.json')).stem, '3 Sandaime');
  assert.equal(opened[3].stem, '4 Yondaime');
  assert.equal(store.get('4 Yondaime.md'), 'fourth');
  assert(!store.has('Yondaime.md'));
  context.opened = opened;
  const read = await vm.runInContext('snapshot(dir, opened[1])', context);
  assert.equal(read.content, 'second');
  console.log('missing-note ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
