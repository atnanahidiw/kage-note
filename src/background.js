importScripts('workspace-files.js', 'vendor/jsdiff.js', 'line-diff.js');

const defaults = {side:'right',verticalPosition:'top',width:360,zones:['top-center'],hover:200,hide:600,edgeEnabled:true,depth:18,length:128,retention:100,historyHours:0,historyMinutes:5,theme:'system',startupWorkspace:'last',startupView:'editor'};
let queue=Promise.resolve();
function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('kagenote',1);r.onupgradeneeded=()=>r.result.createObjectStore('handles');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function directory(){const d=await db();const h=await new Promise((resolve,reject)=>{const r=d.transaction('handles').objectStore('handles').get('directory');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(!h||await h.queryPermission({mode:'readwrite'})!=='granted')throw Error('Choose or reconnect the folder in Options.');return h;}
async function read(d,n,fallback){try{return await (await (await d.getFileHandle(n)).getFile()).text();}catch(e){if(e.name==='NotFoundError'&&fallback!==undefined)return fallback;throw e;}}
async function write(d,n,v){const w=await (await d.getFileHandle(n,{create:true})).createWritable();try{await w.write(v);await w.close();}catch(e){await w.abort().catch(()=>{});throw e;}}
async function hash(content){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}
const noteFile = stem => `${stem}.md`;
const saveMetadata = (directory, metadata) =>
  write(directory, metadataFile(metadata.stem), JSON.stringify(metadata, null, 2));

function validSpace(space) {
  return space && typeof space.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(space.id) &&
    typeof space.title === 'string' && Number.isSafeInteger(space.revision) && space.revision >= 0;
}

function validMetadata(metadata, filename) {
  const {space, position} = metadata || {};
  return metadata?.version === 1 && validSpace(space) && safeStem(metadata.stem) && filenameKey(filename) === filenameKey(metadataFile(metadata.stem)) &&
    Number.isInteger(position) && position >= 0 && position < 5 &&
    Array.isArray(metadata.history) && Array.isArray(metadata.detachedHistory);
}

async function namesIn(directory) {
  const names = [];
  for await (const name of directory.keys()) names.push(name);
  return names;
}

function safeStem(stem) {
  return typeof stem === 'string' && stem.length > 0 && stem !== '.' && stem !== '..' &&
    !/[<>:"/\\|?*\u0000-\u001f]/.test(stem);
}

async function noteBytes(directory, stem, fallback) {
  try {
    const handle = await directory.getFileHandle(noteFile(stem));
    return await (await handle.getFile()).arrayBuffer();
  } catch (error) {
    if (error.name === 'NotFoundError' && fallback === null) return null;
    throw error;
  }
}

async function binaryHash(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).join(',');
}

async function removeIfPresent(directory, filename) {
  try { await directory.removeEntry(filename); }
  catch (error) { if (error.name !== 'NotFoundError') throw error; }
}

async function beginMove(directory, metadata, stem, title) {
  const source = metadata.stem;
  if (source === stem) {
    metadata.stem = stem;
    metadata.space.title = title;
    await saveMetadata(directory, metadata);
    return metadata;
  }
  const bytes = await noteBytes(directory, source);
  const digest = await binaryHash(bytes);
  metadata.moving = filenameKey(source) === filenameKey(stem)
    ? {stem: `kagenote-moving-${crypto.randomUUID()}`, title, digest, next: {stem, title, digest}}
    : {stem, title, digest};
  await saveMetadata(directory, metadata);
  return finishMove(directory, metadata);
}

async function finishMove(directory, metadata) {
  const source = metadata.stem;
  const {stem, title, digest, next} = metadata.moving;
  if (!safeStem(stem) || filenameKey(stem) === filenameKey(source) || typeof title !== 'string') {
    throw Error('Invalid workspace rename. The source files were kept.');
  }
  const raw = await read(directory, metadataFile(stem), null);
  let target;
  if (raw) {
    target = JSON.parse(raw);
    if (!validMetadata(target, metadataFile(stem)) || target.space.id !== metadata.space.id ||
        target.movingFrom !== source) throw Error('The destination workspace file already exists.');
  } else {
    if (await noteBytes(directory, stem, null) !== null) throw Error('The destination Markdown file already exists.');
    target = {...metadata, stem, space: {...metadata.space, title}, movingFrom: source};
    delete target.moving;
    if (next) target.moving = next;
    await saveMetadata(directory, target);
  }
  const expected = await noteBytes(directory, source, null);
  const copied = await noteBytes(directory, stem, null);
  if (expected !== null && await binaryHash(expected) !== digest) {
    throw Error('The source note changed during the rename. Both files were kept.');
  }
  if (copied === null || await binaryHash(copied) !== digest) {
    if (expected === null || (copied !== null && copied.byteLength > 0)) {
      throw Error('Could not verify the renamed Markdown file. Both files were kept.');
    }
    await write(directory, noteFile(stem), expected);
    if (await binaryHash(await noteBytes(directory, stem)) !== digest) {
      throw Error('Could not verify the renamed Markdown file. Both files were kept.');
    }
  }
  await removeIfPresent(directory, noteFile(source));
  await removeIfPresent(directory, metadataFile(source));
  delete target.movingFrom;
  await saveMetadata(directory, target);
  return target.moving ? finishMove(directory, target) : target;
}

async function migrateMetadataFilenames(directory, names) {
  for (const name of names) {
    if (name.startsWith('.') || !name.endsWith(metadataSuffix)) continue;
    const raw = await read(directory, name, '');
    if (!raw) continue;
    const metadata = JSON.parse(raw);
    if (!validMetadata(metadata, `.${name}`)) continue;

    const target = metadataFile(metadata.stem);
    const existing = await read(directory, target, '');
    if (existing && existing !== raw) {
      throw Error(`Both “${name}” and “${target}” exist with different metadata. Both files were kept.`);
    }
    if (!existing) await write(directory, target, raw);
    if (await read(directory, target) !== raw || await read(directory, name, '') !== raw) {
      throw Error('Workspace metadata changed during the rename. The source file was kept.');
    }
    await removeIfPresent(directory, name);
    names.delete(name);
    names.add(target);
  }
}

// People may add the position prefix by hand ("Shodaime.md" → "1 Shodaime.md") before KageNote migrates the files.
// Accept that rename instead of trying to move a note that no longer exists.
async function adoptRenamedNote(directory, metadata, names) {
  if (hasPositionPrefix(metadata.stem, metadata.position)) return metadata;
  const keys = new Set(Array.from(names, filenameKey));
  if (keys.has(filenameKey(noteFile(metadata.stem)))) return metadata;
  const stem = [positionPrefix(metadata.position) + metadata.stem, workspaceStem(metadata.space.title, metadata.position)]
    .find(candidate => keys.has(filenameKey(noteFile(candidate))) && !keys.has(filenameKey(metadataFile(candidate))));
  if (!stem) return metadata;
  const source = metadata.stem;
  const adopted = {...metadata, stem};
  await saveMetadata(directory, adopted);
  await removeIfPresent(directory, metadataFile(source));
  return adopted;
}

// The metadata file was renamed by hand too: its name has the prefix but the stem inside does not.
async function adoptRenamedMetadata(directory, metadata, name, names) {
  if (!validMetadata(metadata, metadataFile(metadata.stem ?? ''))) return null;
  const stem = positionPrefix(metadata.position) + metadata.stem;
  if (filenameKey(name) !== filenameKey(metadataFile(stem))) return null;
  const keys = new Set(Array.from(names, filenameKey));
  if (keys.has(filenameKey(noteFile(stem))) || !keys.has(filenameKey(noteFile(metadata.stem)))) {
    const adopted = {...metadata, stem};
    await saveMetadata(directory, adopted);
    return adopted;
  }
  // Only the metadata was renamed: put it back beside its note so the normal migration moves both files.
  await saveMetadata(directory, metadata);
  await removeIfPresent(directory, name);
  return metadata;
}

async function readWorkspaces(directory) {
  const names = new Set(await namesIn(directory));
  await migrateMetadataFilenames(directory, names);
  const records = [];
  const empty = [];
  for (const name of names) {
    if (!name.startsWith('.') || !name.endsWith(metadataSuffix)) continue;
    const raw = await read(directory, name);
    if (!raw) {
      empty.push(filenameKey(name));
      continue;
    }
    const metadata = JSON.parse(raw);
    if (!metadata?.stem && validSpace(metadata?.space) &&
        filenameKey(name) === filenameKey(metadataFile(metadata.space.id))) continue;
    if (safeStem(metadata?.stem) && isNumberedCopy(name, `.${metadata.stem}`, metadataSuffix) &&
        validMetadata(metadata, metadataFile(metadata.stem))) continue;
    if (!validMetadata(metadata, name)) {
      const adopted = await adoptRenamedMetadata(directory, metadata, name, names);
      if (!adopted) throw Error('Invalid workspace metadata.');
      records.push(adopted);
      continue;
    }
    records.push(metadata);
  }
  const pendingTargets = new Set(records.filter(record => safeStem(record.moving?.stem))
    .map(record => filenameKey(metadataFile(record.moving.stem))));
  if (empty.some(name => !pendingTargets.has(name))) throw Error('Invalid empty workspace metadata.');
  return records;
}

async function finishInitialization(directory, metadata) {
  const filename = noteFile(metadata.stem);
  const existing = await read(directory, filename, null);
  let content = existing ?? '';
  if (!content && metadata.position === 0) {
    const response = await fetch(chrome.runtime.getURL('src/placeholder.md'), {cache: 'no-store'});
    if (!response.ok) throw Error('Could not load the starter Markdown file.');
    content = await response.text();
  }
  if (existing !== content) await write(directory, filename, content);
  metadata.space.headHash = await hash(content);
  delete metadata.initializing;
  await saveMetadata(directory, metadata);
}

async function openWorkspaces(directory) {
  let records = await readWorkspaces(directory);
  if (records.some(record => record.moving || record.movingFrom)) {
    const stems = new Set(records.map(record => record.stem));
    for (const record of records) {
      if (record.movingFrom && stems.has(record.movingFrom)) continue;
      if (record.movingFrom) {
        await noteBytes(directory, record.stem);
        delete record.movingFrom;
        await saveMetadata(directory, record);
      }
      if (record.moving) await finishMove(directory, record);
    }
    records = await readWorkspaces(directory);
  }
  const workspaces = new Map();
  for (const record of records) {
    if (workspaces.has(record.position)) throw Error('Duplicate workspace position.');
    workspaces.set(record.position, record);
  }
  for (let position = 0; position < 5; position++) {
    let metadata = workspaces.get(position);
    if (metadata && !metadata.initializing && !metadata.moving && !metadata.movingFrom) {
      metadata = await adoptRenamedNote(directory, metadata, await namesIn(directory));
    }
    if (!metadata) {
      const space = {id: crypto.randomUUID(), title: workspaceTitles[position], revision: 0};
      const stem = freeWorkspaceStem(space.title, await namesIn(directory), position);
      metadata = {version: 1, position, stem, space, history: [], detachedHistory: [], initializing: true};
      await saveMetadata(directory, metadata);
    }
    if (metadata.initializing) await finishInitialization(directory, metadata);
    if (!metadata.defaultTitleUpdated && metadata.space.title === `KageNote ${position + 1}`) {
      if (metadata.pending) await recover(directory, metadata);
      const title = workspaceTitles[position];
      const stem = freeWorkspaceStem(title, await namesIn(directory), position);
      metadata.defaultTitleUpdated = true;
      metadata = await beginMove(directory, metadata, stem, title);
    }
    if (!hasPositionPrefix(metadata.stem, position)) {
      // Migrate older title-only filenames to the position-prefixed form.
      if (metadata.pending) await recover(directory, metadata);
      const stem = freeWorkspaceStem(metadata.space.title, await namesIn(directory), position);
      metadata = await beginMove(directory, metadata, stem, metadata.space.title);
    }
    workspaces.set(position, metadata);
  }
  return [...workspaces.values()].sort((a, b) => a.position - b.position);
}

async function recover(directory, metadata) {
  const transaction = metadata.pending;
  const space = metadata.space;
  if (!transaction || transaction.revision !== space.revision) throw Error('Invalid pending workspace save.');
  const current = await read(directory, noteFile(metadata.stem));
  const digest = await hash(current);
  if (digest !== transaction.oldHash && digest !== transaction.newHash) {
    throw Error('The note changed during an interrupted save. Back up the files before repair.');
  }
  const next = digest === transaction.newHash ? current : applyDiff(current, transaction.forward);
  if (await hash(next) !== transaction.newHash) throw Error('Invalid recovery diff.');
  if (digest !== transaction.newHash) await write(directory, noteFile(metadata.stem), next);
  space.revision = transaction.nextRevision;
  space.headHash = transaction.newHash;
  space.updatedAt = transaction.time;
  metadata.history = transaction.history;
  metadata.detachedHistory = transaction.detachedHistory;
  delete metadata.pending;
  await saveMetadata(directory, metadata);
}

function entry(space, revision, newer, older, time) {
  return {spaceId: space.id, parent: revision, revision, time, diff: diff(newer, older)};
}

function historyWithoutNoops(history) {
  const changes = [];
  let fromRevision;
  for (const checkpoint of history) {
    if (!diffEdits(checkpoint.diff).some(edit => edit.remove || edit.insert.length)) {
      fromRevision ??= checkpoint.fromRevision ?? checkpoint.revision + 1;
      continue;
    }
    // Skipping a checkpoint with identical text only changes the source revision.
    changes.push(fromRevision === undefined ? checkpoint : {...checkpoint, fromRevision});
    fromRevision = undefined;
  }
  return changes;
}

function isNumberedCopy(name, stem, suffix) {
  const file = filenameKey(name);
  const prefix = filenameKey(stem) + ' ';
  const number = file.slice(prefix.length, -suffix.length);
  return file.startsWith(prefix) && file.endsWith(suffix) && /^\d+$/.test(number) && Number(number) >= 2;
}

async function fileCopies(directory, workspaces, metadata) {
  const managed = new Set(workspaces.flatMap(({stem}) => [noteFile(stem), metadataFile(stem)]).map(filenameKey));
  const reviews = Array.isArray(metadata.cloudReviews) ? metadata.cloudReviews : [];
  const files = [];
  for (const name of await namesIn(directory)) {
    if (managed.has(filenameKey(name))) continue;
    if (isNumberedCopy(name, metadata.stem, '.md')) {
      let reviewed = false;
      const review = reviews.find(entry => entry?.name === name);
      if (review) {
        try {
          const file = await (await directory.getFileHandle(name)).getFile();
          reviewed = review.size === file.size && review.modified === file.lastModified;
        } catch {
          // A cloud placeholder can be listed before the browser can read it.
        }
      }
      files.push({name, kind: 'note', reviewed});
    } else if (isNumberedMetadataCopy(name, metadata.stem)) {
      files.push({name, kind: 'metadata'});
    }
  }
  return files.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
}

function isNumberedMetadataCopy(name, stem) {
  const filename = name.startsWith('.') ? name.slice(1) : name;
  return isNumberedCopy(filename, stem, metadataSuffix) ||
    isNumberedCopy(filename, stem + '.workspace', '.json');
}

async function reviewCopy(directory, workspaces, metadata, name) {
  const files = await fileCopies(directory, workspaces, metadata);
  if (!files.some(file => file.name === name && file.kind === 'note')) throw Error('The selected iCloud copy is unavailable.');
  const file = await (await directory.getFileHandle(name)).getFile();
  const content = await file.text();
  return {name, content, hash: await hash(content), size: file.size, modified: file.lastModified};
}

// Read a workspace note. A note deleted outside KageNote reads as empty, so the next save recreates it
// (nothing is written here). A note that iCloud offloaded (macOS shows a hidden ".<name>.icloud"
// placeholder instead) is never treated as empty, because saving over it could replace the real note.
async function noteText(d, metadata) {
  const name = noteFile(metadata.stem);
  const text = await read(d, name, null);
  if (text !== null) return text;
  const placeholder = filenameKey(`.${name}.icloud`);
  if ((await namesIn(d)).some(entry => filenameKey(entry) === placeholder)) {
    throw Error(`“${name}” is stored only in iCloud. In Finder, choose Keep Downloaded for your notes folder, then try again.`);
  }
  return '';
}

// Turn file-system errors into steps the user can act on instead of the browser's generic text.
function errorMessage(error) {
  if (error?.name === 'NotFoundError') {
    return 'A note file or the notes folder could not be found. If you moved or renamed the folder, choose it again in Folder settings. If it is in iCloud Drive, keep it downloaded on this device.';
  }
  if (error?.name === 'NotReadableError') {
    return 'The notes folder could not be read. If it is in iCloud Drive, keep it downloaded on this device, then try again.';
  }
  return error?.message || String(error);
}

async function snapshot(d, metadata, base) {
  if (metadata.pending) await recover(d, metadata);
  const {space, history} = metadata;
  const content = await noteText(d, metadata);
  const digest = await hash(content);
  const external = Boolean(space.headHash && space.headHash !== digest);
  if (!external) {
    return {metadata, space, content, history, digest};
  }

  // A reverse diff cannot recover unchanged lines overwritten outside KageNote.
  // Only bridge the chain when the previous head matches its durable hash.
  const previous = typeof base === 'string' && await hash(base) === space.headHash ? base : null;
  return {metadata, space, content, history, digest, external, previous};
}

async function commit(d, current, content, forceCheckpoint = false) {
  const {metadata, space, digest, external, previous} = current;
  const now = Date.now();
  const time = new Date(now).toISOString();
  const settings = {...defaults, ...(await chrome.storage.local.get('settings')).settings};
  const intervalMinutes = settings.historyHours * 60 + settings.historyMinutes;
  const oldRevision = space.revision;
  let revision = oldRevision;
  const archived = external && previous === null && current.history.length > 0;
  const detachedHistory = archived
    ? [...metadata.detachedHistory, {revision: oldRevision, history: current.history}]
    : metadata.detachedHistory;
  const history = archived ? [] : current.history.slice();
  if (external && previous !== null) {
    history.unshift(entry(space, revision++, current.content, previous, time));
  }
  if (content !== current.content || previous === null) {
    const checkpoint = entry(space, revision++, content, current.content, time);
    if (!external && !forceCheckpoint && intervalMinutes > 0) {
      const latest = history[0];
      const elapsed = now - Date.parse(latest?.time);
      if (latest?.intervalMinutes === intervalMinutes &&
          (latest.fromRevision ?? latest.revision + 1) === oldRevision &&
          elapsed >= 0 && elapsed < intervalMinutes * 60_000) {
        const baseline = applyDiff(current.content, latest.diff);
        history[0] = {...latest, fromRevision: revision, diff: diff(content, baseline)};
      } else {
        history.unshift({...checkpoint, intervalMinutes});
      }
    } else {
      history.unshift(checkpoint);
    }
  }
  const retainedHistory = historyWithoutNoops(history).slice(0, Math.max(1, Math.min(1000, settings.retention)));
  metadata.pending = {
    revision: oldRevision, nextRevision: revision, oldHash: digest,
    newHash: await hash(content), time,
    forward: diff(current.content, content), history: retainedHistory, detachedHistory,
  };
  await saveMetadata(d, metadata);
  await recover(d, metadata);
  return {space, content, changed: true, archived: Boolean(archived)};
}

async function operate(m) {
  const d = await directory();
  const workspaces = await openWorkspaces(d);
  const metadata = workspaces.find(entry => entry.space.id === m.id);
  const space = metadata?.space;
  switch (m.op) {
    case 'list':
      return workspaces.map(entry => entry.space);
    case 'backup': {
      const spaces = [];
      for (const record of workspaces) {
        const {space, detachedHistory} = record;
        const current = await snapshot(d, record, space.id === m.id ? m.base : undefined);
        if (current.external && current.previous === null && current.history.length) {
          throw Error(`Save an edit in “${space.title}” to archive its detached history before exporting a backup.`);
        }
        const canBridge = current.external && current.previous !== null;
        const history = canBridge
          ? [entry(space, space.revision, current.content, current.previous, new Date().toISOString()), ...current.history]
          : current.history;
        const metadata = {...space, headHash: current.digest, revision: space.revision + (canBridge ? 1 : 0)};
        spaces.push({space: metadata, content: current.content,
          history: historyWithoutNoops(history).slice(0, 1000), detachedHistory});
      }
      return {format: 'kagenote-backup', version: 1, exportedAt: new Date().toISOString(),
        spaces, settings: {...defaults, ...(await chrome.storage.local.get('settings')).settings}};
    }

  }
  if (!space) throw Error('This space is unavailable in the active folder. Your draft can still be exported.');
  if (m.op === 'file-conflicts') return fileCopies(d, workspaces, metadata);
  const current = await snapshot(d, metadata, m.base);
  switch (m.op) {
    case 'read': {
      const copies = m.includeHistory === false ? await fileCopies(d, workspaces, metadata) : undefined;
      return {space, content: current.content, history: m.includeHistory === false ? undefined : historyWithoutNoops(current.external ? (current.previous === null ? [] : [
          entry(space, space.revision, current.content, current.previous, new Date().toISOString()), ...current.history
        ]) : current.history),
        hasFileCopies: copies && copies.length > 0,
        hasFileConflicts: copies?.some(file => !file.reviewed),
        external: current.external, historyUnavailable: current.external && current.previous === null};
    }
    case 'review-file-conflict': {
      const copy = await reviewCopy(d, workspaces, metadata, m.name);
      return {copy, content: current.content, hash: current.digest, revision: space.revision};
    }
    case 'resolve-file-conflict': {
      if (typeof m.content !== 'string') throw Error('Invalid resolution.');
      const copy = await reviewCopy(d, workspaces, metadata, m.name);
      if (m.hash !== current.digest || m.revision !== space.revision || m.copyHash !== copy.hash) {
        throw Error('The note or iCloud copy changed. Reopen the comparison before saving.');
      }
      const reviews = Array.isArray(metadata.cloudReviews) ? metadata.cloudReviews : [];
      metadata.cloudReviews = [
        ...reviews.filter(review => review?.name !== copy.name),
        {name: copy.name, hash: copy.hash, size: copy.size, modified: copy.modified},
      ].slice(-100);
      if (m.content === current.content) {
        await saveMetadata(d, metadata);
        return {space, content: current.content, changed: false};
      }
      return commit(d, current, m.content, true);
    }
    case 'rename': {
      if (typeof m.title !== 'string' || !m.title.trim()) throw Error('A title is required.');
      const title = m.title.trim().slice(0, 100);
      if (space.title === title) return workspaces.map(entry => entry.space);
      const stem = workspaceStem(title, metadata.position);
      const source = metadata.stem;
      const oldFiles = new Set([noteFile(source), metadataFile(source)].map(filenameKey));
      const destination = new Set([noteFile(stem), metadataFile(stem)].map(filenameKey));
      if ((await namesIn(d)).some(name => destination.has(filenameKey(name)) && !oldFiles.has(filenameKey(name)))) {
        throw Error('A file with that workspace name already exists. Choose a different title.');
      }
      metadata.defaultTitleUpdated = true;
      const updated = await beginMove(d, metadata, stem, title);
      return workspaces.map(record => record === metadata ? updated.space : record.space);
    }
    case 'save':
      if (typeof m.content !== 'string' || !Number.isSafeInteger(m.revision)) throw Error('Invalid save request.');
      if (typeof m.expectedContent === 'string' && current.content !== m.expectedContent) {
        const merged = mergeIndependentEdits(m.expectedContent, m.content, current.content);
        if (merged === null) return {conflict: true, space, content: current.content, external: current.external};
        const result = merged === current.content
          ? {space, content: current.content, changed: false}
          : await commit(d, current, merged, true);
        return {...result, mergedContent: merged, external: merged === current.content && current.external};
      }
      if (space.revision !== m.revision) return {conflict: true, space, content: current.content};
      if (current.content === m.content && (!current.external || current.previous === null)) {
        return {space, content: current.content, changed: false};
      }
      return commit(d, current, m.content, m.forceCheckpoint === true);
    default:
      throw Error('Unsupported operation.');
  }
}
function validHistoryIntervalSetting(name, value) {
  if (name === 'historyHours') return Number.isInteger(value) && value >= 0 && value <= 999;
  if (name === 'historyMinutes') return Number.isInteger(value) && value >= 0 && value <= 55 && value % 5 === 0;
  if (name === 'startupWorkspace') return ['last', '0', '1', '2', '3', '4'].includes(value);
  if (name === 'startupView') return ['editor', 'preview'].includes(value);
  if (name === 'edgeEnabled') return typeof value === 'boolean';
  return true;
}

let settingsQueue = Promise.resolve();
function saveSettings(change) {
  const update = settingsQueue.then(async () => {
    const {settings} = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({settings: {...settings, ...change(settings)}});
  });
  settingsQueue = update.catch(() => {});
  return update;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.target !== 'worker' || message.op !== 'update-setting') return;
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('src/options.html') ||
      !Object.hasOwn(defaults, message.name) || !validHistoryIntervalSetting(message.name, message.value)) {
    reply({ok: false, error: 'Invalid setting request.'});
    return;
  }
  saveSettings(() => ({[message.name]: message.value}))
    .then(() => reply({ok: true}), error => reply({ok: false, error: errorMessage(error)}));
  return true;
});

function viewStateKey(tabId) {
  return `view-state:${tabId}`;
}

async function viewState(tabId, state) {
  const storage = chrome.storage.session;
  if (!storage || !Number.isInteger(tabId)) return null;
  const key = viewStateKey(tabId);
  if (state === undefined) return (await storage.get(key))[key] ?? null;
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(id);
  const positions = Array.isArray(state?.positions) ? state.positions.slice(0, 5) : [];
  const clean = {
    active: validId(state?.active) ? state.active : null,
    preview: state?.preview === true,
    positions: positions.filter(row => Array.isArray(row) && validId(row[0]) &&
      row.slice(1, 4).length === 3 && row.slice(1, 4).every(value => Number.isFinite(value) && value >= 0))
      .map(row => row.slice(0, 4)),
  };
  await storage.set({[key]: clean});
}

chrome.tabs?.onRemoved?.addListener(tabId => {
  chrome.storage.session?.remove(viewStateKey(tabId)).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'worker' || message.op === 'update-setting') return;
  const respond = task => {
    task.then(value => reply({ok: true, value}), error => reply({ok: false, error: errorMessage(error)}));
    return true;
  };
  if (message.op === 'settings') {
    return respond(chrome.storage.local.get('settings').then(({settings}) => ({...defaults, ...settings})));
  }
  if (message.op === 'toggle-edge' && (sender.tab || sender.url === chrome.runtime.getURL('src/editor.html'))) {
    return respond(saveSettings(settings => ({edgeEnabled: settings?.edgeEnabled === false})));
  }
  if (message.op === 'check-folder' && sender.url === chrome.runtime.getURL('src/options.html')) {
    return respond((async () => {
      const folder = await directory();
      try {
        await folder.keys().next();
      } catch (error) {
        if (error.name === 'NotFoundError' || error.name === 'NotReadableError') {
          throw Error('The notes folder is unavailable. If it is in iCloud Drive, keep it downloaded on this device.');
        }
        throw error;
      }
      if (message.reconnected === true) {
        chrome.runtime.sendMessage({target: 'views', type: 'folder-reconnected'}).catch(() => {});
      }
    })());
  }
  if (sender.url?.split('?')[0] !== chrome.runtime.getURL('src/editor.html')) {
    reply({ok: false, error: 'Untrusted sender.'});
    return;
  }
  if (message.op === 'view-state') return respond(viewState(sender.tab?.id, message.state));
  if (!['list', 'read', 'save', 'rename', 'backup', 'file-conflicts', 'review-file-conflict', 'resolve-file-conflict'].includes(message.op)) {
    reply({ok: false, error: 'Unsupported operation.'});
    return;
  }
  const task = queue.then(() => operate(message));
  queue = task.catch(() => {});
  return respond(task.then(value => {
    if (message.op === 'rename' || message.op === 'resolve-file-conflict' || (message.op === 'save' && value.changed)) {
      chrome.runtime.sendMessage({target: 'views', type: 'changed', id: message.id}).catch(() => {});
    }
    if (message.op === 'save' && !value.conflict) {
      const {content, ...result} = value;
      return result;
    }
    return value;
  }));
});
let settingsBroadcast = 0;
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  // The content scripts cannot rely on events for trusted-only storage.
  const message = {type: 'settings-changed', settings: {...defaults, ...changes.settings.newValue}};
  const broadcast = ++settingsBroadcast;
  chrome.tabs.query({}).then(tabs => {
    if (broadcast !== settingsBroadcast) return;
    return Promise.allSettled(tabs.filter(tab => tab.id !== undefined)
      .map(tab => chrome.tabs.sendMessage(tab.id, message)));
  }).catch(console.error);
});

async function toggle(tab){
  if(tab?.id!==undefined){
    try{await chrome.tabs.sendMessage(tab.id,{type:'toggle'});return;}catch{}
    // Tabs opened before the extension was installed or reloaded have no live content script; inject one and retry.
    try{
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['src/shortcuts.js','src/content.js']});
      await new Promise(r=>setTimeout(r,150));
      await chrome.tabs.sendMessage(tab.id,{type:'toggle'});
      return;
    }catch{}
  }
  if(tab?.id!==undefined&&armed.has(tab.id)){await openWindow(tab);return;}
  await notifyUnavailable(tab);
}
// The panel cannot open here (restricted page, or an incognito tab where extension pages are blocked).
// Say so on the toolbar tooltip and badge; a second click or shortcut press soon after opens the editor in a window of its own.
const armed=new Map(),ARMED_MS=8000;
function pageLabel(url){
  try{const u=new URL(url);return u.protocol==='http:'||u.protocol==='https:'?u.host:u.protocol==='file:'?'this file':u.host?`${u.protocol}//${u.host}`:u.protocol+u.pathname;}catch{return 'this page';}
}
async function notifyUnavailable(tab){
  if(tab?.id===undefined)return;
  // A popup from the toolbar button is easier to notice than a tooltip; fall back to the badge if the browser refuses it.
  try{
    await chrome.action.setPopup({tabId:tab.id,popup:`src/popup.html?tab=${tab.id}&label=${encodeURIComponent(pageLabel(tab.url))}`});
    await chrome.action.openPopup({windowId:tab.windowId});
    setTimeout(()=>resetPopup(tab.id),30000);
    return;
  }catch{await resetPopup(tab.id);}
  const tabId=tab.id,title=`Thy retainer is forbidden entry to ${pageLabel(tab.url)}. Click once more, and it shall answer in a window of its own.`;
  clearTimeout(armed.get(tabId));
  armed.set(tabId,setTimeout(()=>{armed.delete(tabId);chrome.action.setBadgeText({tabId,text:''}).catch(()=>{});chrome.action.setTitle({tabId,title:''}).catch(()=>{});},ARMED_MS));
  try{
    await chrome.action.setTitle({tabId,title});
    await chrome.action.setBadgeBackgroundColor({tabId,color:'#ec5865'});
    await chrome.action.setBadgeText({tabId,text:'!'});
  }catch{}
}
function resetPopup(tabId){return chrome.action.setPopup({tabId,popup:''}).catch(()=>{});}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.target!=='worker'||(message.op!=='open-window'&&message.op!=='popup-closed'))return;
  if(sender.id!==chrome.runtime.id||sender.url?.split('?')[0]!==chrome.runtime.getURL('src/popup.html')||!Number.isInteger(message.tabId))return;
  resetPopup(message.tabId);
  if(message.op==='popup-closed'){reply({ok:true});return;}
  chrome.tabs.get(message.tabId).then(openWindow).then(()=>reply({ok:true}),()=>reply({ok:false}));
  return true;
});
async function openWindow(tab){
  clearTimeout(armed.get(tab.id));armed.delete(tab.id);
  chrome.action.setBadgeText({tabId:tab.id,text:''}).catch(()=>{});chrome.action.setTitle({tabId:tab.id,title:''}).catch(()=>{});
  const url=chrome.runtime.getURL('src/editor.html');
  // Extension pages cannot load in incognito tabs, so an incognito tab opens the editor in a regular window.
  if(tab.incognito){
    const normal=(await chrome.windows.getAll()).find(w=>!w.incognito);
    if(normal)await chrome.tabs.create({windowId:normal.id,url});else await chrome.windows.create({url,incognito:false});
  }else await chrome.tabs.create({url});
}
chrome.action.onClicked.addListener(toggle);chrome.commands.onCommand.addListener(async c=>{if(c==='toggle-note'){const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});await toggle(tab);}});chrome.runtime.onInstalled.addListener(()=>chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'}));
