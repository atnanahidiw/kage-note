const $=s=>document.querySelector(s);
const hasDirectoryPicker = typeof window.showDirectoryPicker === 'function';
const directoryPickerError = 'Folder access is unavailable. See the browser instructions under Notes folder.';
$('#folderPickerHelp').hidden = hasDirectoryPicker;
$('#choose').disabled = !hasDirectoryPicker;
const reconnect = $('#reconnect');
reconnect.disabled = true;
let folderHandle;
function pickDirectory() {
  if (!hasDirectoryPicker) throw new Error(directoryPickerError);
  return window.showDirectoryPicker({mode: 'readwrite'});
}
function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('kagenote',1);r.onupgradeneeded=()=>r.result.createObjectStore('handles');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}async function get(){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('handles').objectStore('handles').get('directory');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}async function put(h){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('handles','readwrite');t.objectStore('handles').put(h,'directory');t.oncomplete=resolve;t.onerror=()=>reject(t.error);});}
async function showFolder(reconnected = false) {
  const h = folderHandle;
  reconnect.disabled = !hasDirectoryPicker || !h;
  if (!h) { $('#folder').textContent = 'No folder selected.'; return; }
  const permission = await h.queryPermission({mode: 'readwrite'});
  if (permission !== 'granted') {
    $('#folder').textContent = `Not connected: ${h.name}. Reconnect the folder to save notes.`;
    return;
  }
  const result = await chrome.runtime.sendMessage({target: 'worker', op: 'check-folder', reconnected});
  if (!result?.ok) throw Error(result?.error || 'Could not check the notes folder.');
  $('#folder').textContent = `Connected: ${h.name}`;
}
$('#choose').onclick=async()=>{try{const h=await pickDirectory();await put(h);folderHandle=h;await showFolder();}catch(e){$('#folder').textContent=e.message;}};
reconnect.onclick = async () => {
  try {
    // Request permission directly from the click, before any IndexedDB work.
    const permission = await folderHandle.requestPermission({mode: 'readwrite'});
    await showFolder(permission === 'granted');
  } catch (error) {
    $('#folder').textContent = error.message;
  }
};
window.addEventListener('focus', () => showFolder().catch(error => { $('#folder').textContent = error.message; }));

const numericSettings = {
  width: [280, 600, 360],
  hover: [0, 5000, 200],
  hide: [0, 5000, 600],
  depth: [2, 32, 18],
  length: [16, 200, 128],
  retention: [1, 1000, 100],
  historyHours: [0, 999, 0],
  historyMinutes: [0, 55, 5, 5],
};
const selectSettings = ['side', 'verticalPosition', 'theme', 'startupWorkspace'];
let pendingSettings = Promise.resolve();

function showPreferences(settings) {
  for (const name of [...selectSettings, ...Object.keys(numericSettings)]) $('#' + name).value = settings[name];
  for (const box of document.querySelectorAll('#zones input')) box.checked = settings.zones.includes(box.value);
  $('#chord').value = settings.chord.join(' ');
  for (const group of document.querySelectorAll('#preferences fieldset')) group.disabled = false;
}

function updateSetting(name, value, status = $('#status')) {
  status.textContent = 'Saving…';
  const save = pendingSettings.then(async () => {
    const result = await chrome.runtime.sendMessage({target: 'worker', op: 'update-setting', name, value});
    if (!result?.ok) throw Error(result?.error || 'Could not save the setting.');
  });
  pendingSettings = save.catch(() => {});
  return save.then(() => { status.textContent = 'Saved.'; }, error => {
    status.textContent = error.message;
  });
}

function saveChord() {
  const field = $('#chord');
  const chord = field.value.toLowerCase().trim().split(/\s+/);
  if (chord.length !== 2 || chord[0] === chord[1] || chord.some(key => !/^[a-z]$/.test(key))) {
    $('#chordStatus').textContent = 'Enter two different letters.';
    return;
  }
  field.value = chord.join(' ');
  updateSetting('chord', chord, $('#chordStatus'));
}

$('#chord').addEventListener('change', saveChord);
$('#preferences').addEventListener('change', ({target}) => {
  if (target.closest('#zones')) {
    updateSetting('zones', [...document.querySelectorAll('#zones input:checked')].map(box => box.value));
  } else if (selectSettings.includes(target.id)) {
    updateSetting(target.id, target.value);
  } else if (Object.hasOwn(numericSettings, target.id)) {
    const [min, max, fallback, step = 1] = numericSettings[target.id];
    const value = Number.isFinite(target.valueAsNumber)
      ? Math.max(min, Math.min(max, Math.round(target.valueAsNumber / step) * step))
      : fallback;
    target.value = value;
    updateSetting(target.id, value);
  }
});

async function loadPreferences() {
  const result = await chrome.runtime.sendMessage({target: 'worker', op: 'settings'});
  if (!result?.ok) throw Error(result?.error || 'Could not load preferences.');
  showPreferences(result.value);
}
loadPreferences().catch(error => { $('#status').textContent = error.message; });
get().then(handle => {
  folderHandle = handle;
  return showFolder();
}).catch(error => { $('#folder').textContent = error.message; });


let backup=null, backupSelection=0;
$('#backupFile').onchange=async e=>{const selection=++backupSelection;backup=null;$('#restoreBackup').disabled=true;$('#backupPreview').textContent='';try{const file=e.target.files[0];if(!file)return;if(file.size>50*1024*1024)throw Error('Backup exceeds 50 MB.');const restored=validateBackup(JSON.parse(await file.text()));if(selection!==backupSelection)return;backup=restored;$('#backupPreview').textContent=`${backup.spaces.length} spaces:\n`+backup.spaces.map(x=>`${x.space.title} (revision ${x.space.revision}, ${x.history.length} history entries)`).join('\n')+'\nThe selected folder becomes the active notes folder and these settings replace current settings.';$('#restoreBackup').disabled=!hasDirectoryPicker;$('#backupStatus').textContent=hasDirectoryPicker?'':directoryPickerError;}catch(err){$('#backupStatus').textContent=err.message;}};
$('#restoreBackup').onclick = async () => {
  if (!backup) return;
  const selected = backup;
  $('#restoreBackup').disabled = true;
  try {
    const folder = await pickDirectory();
    for await (const name of folder.keys()) throw Error('Choose an empty folder. No files were changed.');
    const filenames = [];
    for (let position = 0; position < 5; position++) {
      const entry = selected.spaces[position] || {
        space: {title: workspaceTitles[position], revision: 0},
        content: '', history: [],
      };
      const id = crypto.randomUUID();
      const space = {...entry.space, id};
      const stem = freeWorkspaceStem(space.title, filenames, position);
      filenames.push(`${stem}.md`, metadataFile(stem));
      const assignId = history => history.map(revision => ({...revision, spaceId: id}));
      const metadata = {
        version: 1, position, stem, space, history: assignId(entry.history),
        detachedHistory: (entry.detachedHistory || []).map(archive => ({
          revision: archive.revision, history: assignId(archive.history),
        })),
      };
      for (const [filename, content] of [
        [`${stem}.md`, entry.content],
        [metadataFile(stem), JSON.stringify(metadata, null, 2)],
      ]) {
        const file = await folder.getFileHandle(filename, {create: true});
        const stream = await file.createWritable();
        await stream.write(content);
        await stream.close();
      }
    }
    await put(folder);
    folderHandle = folder;
    await pendingSettings;
    await chrome.storage.local.set({settings: selected.settings});
    await loadPreferences();
    $('#backupStatus').textContent = 'Backup restored. Reload open KageNote panels after saving or copying their drafts.';
    await showFolder();
  } catch (error) {
    $('#backupStatus').textContent = error.message;
    $('#restoreBackup').disabled = !hasDirectoryPicker;
  }
};

chrome.commands.getAll().then(commands=>{const cmd=commands.find(c=>c.name==='toggle-note');$('#binding').textContent='Browser shortcut: '+(cmd?.shortcut||'Not assigned');});

const record = $('#record');
let recording = false;
const keys = new Set();
record.onclick = () => {
  recording = true;
  keys.clear();
  $('#chordStatus').textContent = 'Hold two different letters together, or press Esc to cancel.';
};
document.addEventListener('keydown', event => {
  if (!recording || event.isComposing || event.repeat) return;
  event.preventDefault();
  if (event.key === 'Escape') { recording = false; $('#chordStatus').textContent = 'Recording canceled.'; return; }
  const key = event.key.toLowerCase();
  if (!/^[a-z]$/.test(key) || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
    keys.clear();
    $('#chordStatus').textContent = 'Use two letters without modifiers.';
    return;
  }
  keys.add(key);
  if (keys.size === 2) {
    $('#chord').value = [...keys].join(' ');
    recording = false;
    saveChord();
  }
});
document.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));

// Show the shortcuts page address for the browser in use; chrome:// works in every Chromium browser as a fallback.
{
  const ua = navigator.userAgent;
  const scheme = /\bEdg\//.test(ua) ? 'edge' : /\bOPR\//.test(ua) ? 'opera' : /\bVivaldi\//.test(ua) ? 'vivaldi'
    : /\bWhale\//.test(ua) ? 'whale' : navigator.brave ? 'brave' : 'chrome';
  const page = document.getElementById('shortcutsPage');
  if (page) page.textContent = `${scheme}://extensions/shortcuts`;
}
window.addEventListener('blur', () => keys.clear());
