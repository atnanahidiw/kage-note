const fs=require('fs'),vm=require('vm'),assert=require('assert'),{webcrypto}=require('crypto');
const store=new Map();let fail='';const dir={async *keys(){yield* store.keys()},async getFileHandle(name,opts){if(!store.has(name)&&!opts?.create){const e=new Error();e.name='NotFoundError';throw e;}return {async getFile(){return {text:async()=>store.get(name),arrayBuffer:async()=>Uint8Array.from(Buffer.from(store.get(name))).buffer}},async createWritable(){return {async write(v){this.value=v},async close(){if(name===fail){fail='';throw Error('simulated interruption')}store.set(name,typeof this.value==='string'?this.value:Buffer.from(this.value).toString())},async abort(){}}}}},async removeEntry(name){store.delete(name)}};
const chrome={runtime:{onMessage:{addListener(){}},onInstalled:{addListener(){}},sendMessage:async()=>{}},action:{onClicked:{addListener(){}}},commands:{onCommand:{addListener(){}}},storage:{onChanged:{addListener(){}},local:{get:async()=>({})}}};
const context=vm.createContext({chrome,crypto:webcrypto,TextEncoder,console});vm.runInContext(fs.readFileSync('src/background.js','utf8').replace(/^importScripts\((.*)\);/m, (_, scripts) => [...scripts.matchAll(/'([^']+)'/g)].map(([, file]) => fs.readFileSync('src/' + file, 'utf8')).join('\n;\n')),context);
(async () => {
  const old = 'old first\nkeep this line\nold last\n';
  const next = 'new first\nkeep this line\nnew last\n';
  const metadata = {version: 1, position: 0, stem: 'test', space: {id: 'test', title: 'Test', revision: 0},
    history: [], detachedHistory: []};
  store.set('test.md', old);
  store.set('.test.workspace.json', JSON.stringify(metadata));
  Object.assign(context, {dir, metadata, next});

  fail = 'test.md';
  await assert.rejects(vm.runInContext(
    '(async () => commit(dir, await snapshot(dir, metadata), next))()', context));
  assert.equal(store.size, 2);
  const pending = JSON.parse(store.get('.test.workspace.json')).pending;
  assert.deepEqual(pending.forward, [
    {start: 0, remove: 1, insert: ['new first']},
    {start: 2, remove: 1, insert: ['new last']},
  ]);

  const pendingMetadata = store.get('.test.workspace.json');
  store.set('test.workspace.json', pendingMetadata);
  store.delete('.test.workspace.json');
  fail = '.test.workspace.json';
  await assert.rejects(vm.runInContext('openWorkspaces(dir)', context), /simulated interruption/);
  assert.equal(store.get('test.workspace.json'), pendingMetadata);
  assert.equal(store.get('test.md'), old);

  store.set('.test.workspace.json', JSON.stringify({...metadata, history: []}));
  await assert.rejects(vm.runInContext('openWorkspaces(dir)', context), /Both files were kept/);
  assert.equal(store.get('test.workspace.json'), pendingMetadata);

  // A retry may find the complete copy from a previous attempt.
  store.set('.test.workspace.json', pendingMetadata);
  context.reloaded = (await vm.runInContext('readWorkspaces(dir)', context))[0];
  assert(!store.has('test.workspace.json'));
  await vm.runInContext('snapshot(dir, reloaded)', context);
  assert.equal(store.get('test.md'), next);
  const recovered = JSON.parse(store.get('.test.workspace.json'));
  assert.equal(recovered.space.revision, 1);
  assert(!recovered.pending);
  assert.equal(store.size, 2);
  assert.deepEqual(recovered.history[0].diff, [
    {start: 0, remove: 1, insert: ['old first']},
    {start: 2, remove: 1, insert: ['old last']},
  ]);
  context.recovered = recovered;
  assert.equal(vm.runInContext('applyDiff(next, recovered.history[0].diff)', context), old);

  fail = '.New name.workspace.json';
  await assert.rejects(vm.runInContext("beginMove(dir, recovered, 'New name', 'New name')", context));
  // Some file systems leave an empty file when the first write aborts.
  store.set('.New name.workspace.json', '');
  await vm.runInContext('openWorkspaces(dir)', context);
  // Opening also migrates the finished rename to the position-prefixed filename.
  assert.equal(store.get('1 New name.md'), next);
  assert.equal(JSON.parse(store.get('.1 New name.workspace.json')).history.length, 1);
  assert(!store.has('New name.md'));
  assert(!store.has('.test.workspace.json'));
  assert(!store.has('test.md'));
  assert.equal(store.size, 10);
  console.log('Interrupted save and rename recovered with the two-file layout.');
})().catch(error => { console.error(error); process.exitCode = 1; });
