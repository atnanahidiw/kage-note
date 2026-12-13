const $=s=>document.querySelector(s),text=createNoteInput($('#text')),status=$('#status');const embedded=parent!==window;document.documentElement.classList.toggle('embedded-note',embedded);let anchor='', visible=!embedded, composing=false, switching=false, closing=false, loadedId=null, draftTitle=null, rememberedId=null;let spaces=[],current=0,revision=0,base='',dirty=false,timer,saving=null,refreshing=false,selected=null,historyCurrent='',historyEntries=[],requestId=0,conflict=null;let contextLost = false;
let refreshTimer;
let renaming;
let hasFileCopies = false;
const titleButton = $('#space');
const titleInput = $('#spaceName');
function markContextLost(error) {
  if (!error?.message?.includes('Extension context invalidated')) return;
  contextLost = true;
  clearTimeout(timer);
  clearInterval(refreshTimer);
}

async function rpc(op, data = {}) {
  if (contextLost) throw Error('Extension context invalidated.');
  let response;
  try {
    response = await chrome.runtime.sendMessage({target: 'worker', op, ...data});
  } catch (error) {
    markContextLost(error);
    throw error;
  }
  if (!response?.ok) throw Error(response?.error || 'KageNote is unavailable. Reload the extension page.');
  return response.value;
}

async function optionalViewState(data) {
  try {
    return await rpc('view-state', data);
  } catch {
    // A lost cursor or preview preference must not stop the editor from loading or closing.
    return null;
  }
}

function setStatus(text, state = 'neutral') {
  status.textContent = text;
  status.dataset.state = state;
}
function message(error) {
  if (contextLost) {
    const help = dirty || draftTitle
      ? 'KageNote was reloaded. Copy your unsaved changes before refreshing this tab.'
      : 'KageNote was reloaded. Refresh this tab to reconnect.';
    setStatus(help, 'alert');
  } else {
    setStatus(error.message || error, 'alert');
  }
}
function showFileConflictsButton() {
  $('#fileConflicts').hidden = !hasFileCopies || !loadedId || switching || loadedId !== spaces[current]?.id;
}
function label() {
  const space = spaces[current];
  const title = $('#space');
  title.textContent = draftTitle && (!draftTitle.id || draftTitle.id === space?.id)
    ? draftTitle.title : space?.title ?? workspaceTitles[0];
  title.disabled = switching;
  title.title = `Rename ${title.textContent}`;
  $('#prev').disabled = $('#next').disabled = switching || spaces.length < 2;
  $('#preview').disabled = switching;
  $('#history').disabled = !loadedId || switching;
  showFileConflictsButton();
}
async function load() {
  if (closing || switching || saving || (dirty && loadedId)) return;
  try {
    const active = spaces[current]?.id ?? rememberedId;
    const list = await rpc('list');
    if (closing || switching || saving || (dirty && loadedId)) return;
    spaces = list;
    const index = spaces.findIndex(space => space.id === active);
    current = index < 0 ? Math.min(current, spaces.length - 1) : index;
    label();
    const firstLoad = !loadedId;
    if (await read() && firstLoad) restorePosition(spaces[current]?.id);
  } catch (error) {
    message(error);
    $('#connectFolder').hidden = false;
  }
}

function showConflict(value) {
  conflict = value;
  $('#remote').value = value.content;
  $('#localDraft').value = text.value;
  setStatus('Compare your draft with the saved note before saving.', 'alert');
  if (visible && !document.querySelector('dialog[open]')) $('#conflictDialog').showModal();
}

async function read() {
  const id = spaces[current]?.id;
  if (!id) return false;
  const request = ++requestId;
  try {
    const value = await rpc('read', {id, base: id === loadedId ? anchor : undefined, includeHistory: false});
    if (request !== requestId || saving || id !== spaces[current]?.id || (dirty && loadedId)) return false;
    const workspaceChanged = loadedId !== id;
    if (workspaceChanged) anchor = '';
    loadedId = id;
    hasFileCopies = value.hasFileCopies === true;
    $('#connectFolder').hidden = true;
    base = value.content;
    if (!value.external) anchor = base;
    revision = value.space.revision;
    if (dirty && text.value !== base) {
      if (base) showConflict(value);
      else timer = setTimeout(save, 500);
    } else {
      if (workspaceChanged || text.value !== base) {
        text.value = base;
        if (!$('#render').hidden) renderMarkdown(base);
      }
      dirty = false;
      if (value.hasFileConflicts) setStatus('iCloud copies found. Review them in the menu.', 'alert');
      else if (value.external) setStatus('External file edit detected. Your next edit will be saved automatically.', 'alert');
      else setStatus('Saved', 'success');
    }
    label();
    if (titleInput.hidden && draftTitle && (!draftTitle.id || draftTitle.id === id)) {
      draftTitle.id = id;
      await saveTitle();
    }
    return true;
  } catch (error) {
    if (request === requestId && id === spaces[current]?.id) {
      hasFileCopies = false;
      showFileConflictsButton();
    }
    message(error);
    $('#connectFolder').hidden = false;
    return false;
  }
}

async function save(forceCheckpoint = false) {
  clearTimeout(timer);
  if (composing) return false;
  if (saving && !await saving) return false;
  if (!dirty) return true;
  if (saving) return false;
  const space = spaces[current];
  if (!loadedId || space?.id !== loadedId || conflict) {
    if (!conflict) setStatus('Draft kept in this panel. Connect the notes folder to save it.', 'alert');
    return false;
  }
  const draft = text.value;
  const task = (async () => {
    setStatus('Saving…');
    try {
      const value = await rpc('save', {
        id: space.id, content: draft, base: anchor, expectedContent: base, revision, forceCheckpoint,
      });
      if (value.conflict) {
        showConflict(value);
        return false;
      }
      const persisted = value.mergedContent ?? draft;
      if (persisted !== draft && text.value !== draft) {
        showConflict({...value, content: persisted});
        return false;
      }
      if (text.value === draft && persisted !== draft) {
        text.value = persisted;
        if (!$('#render').hidden) renderMarkdown(persisted);
      }
      revision = value.space.revision;
      base = persisted;
      if (!value.external) anchor = persisted;
      $('#connectFolder').hidden = true;
      dirty = text.value !== persisted;
      if (dirty) setStatus('Unsaved changes');
      else if (value.archived) setStatus('Saved. Older diffs were archived because the previous file contents were unavailable.', 'alert');
      else setStatus(value.mergedContent !== undefined && value.changed ? 'Merged and saved' : 'Saved', 'success');
      if (dirty) timer = setTimeout(save, 500);
      return !dirty;
    } catch (error) {
      message(error);
      $('#connectFolder').hidden = false;
      return false;
    }
  })();
  saving = task;
  try { return await task; }
  finally { if (saving === task) saving = null; }
}
text.addEventListener('input',()=>{dirty=saving?true:text.value!==base;if(dirty)setStatus('Unsaved changes');else if(loadedId)setStatus('Saved','success');clearTimeout(timer);if(dirty&&!composing)timer=setTimeout(save,500);});const positions = new Map();
function rememberPosition(id) {
  if (id) positions.set(id, {scroll: text.scrollTop, start: text.selectionStart, end: text.selectionEnd});
}
function restorePosition(id) {
  const position = positions.get(id);
  text.setSelectionRange(position?.start ?? 0, position?.end ?? 0);
  text.scrollTop = position?.scroll ?? 0;
}
async function initializeView() {
  const state = await optionalViewState();
  if (state) {
    rememberedId = state.active;
    for (const [id, scroll, start, end] of state.positions) positions.set(id, {scroll, start, end});
    if (state.preview) setPreview(true);
  }
  try {
    const {startupWorkspace, startupView} = await rpc('settings');
    if (startupView === 'preview' || startupView === 'editor') setPreview(startupView === 'preview');
    if (['0', '1', '2', '3', '4'].includes(startupWorkspace)) {
      rememberedId = null;
      current = Number(startupWorkspace);
    }
  } catch (error) {
    message(error);
  }
  await load();
}
async function move(direction) {
  if (closing || switching || spaces.length < 2) return;
  switching = true;
  label();
  try {
    finishTitleEdit();
    if (!await saveTitle()) return;
    if (!await save()) return;
    rememberPosition(spaces[current].id);
    const previous = current;
    text.readOnly = true;
    current = (current + direction + spaces.length) % spaces.length;
    label();
    if (!await read()) {
      current = previous;
      return;
    }
    restorePosition(spaces[current].id);
  } finally {
    text.readOnly = false;
    switching = false;
    label();
  }
}
$('#prev').onclick = () => move(-1);
$('#next').onclick = () => move(1);
$('#menu').onclick = async () => {
  $('#menuDialog').showModal();
  const id = loadedId;
  if (!id || switching) return;
  let files;
  try {
    files = await rpc('file-conflicts', {id});
  } catch {
    // Keep the item hidden when the current folder cannot be checked.
  }
  if (id !== loadedId || id !== spaces[current]?.id) return;
  hasFileCopies = Boolean(files?.length);
  showFileConflictsButton();
};
async function toggleEdgeDetection() {
  try {
    await rpc('toggle-edge');
  } catch (error) {
    message(error);
  }
}
async function openOptions() {
  try {
    await chrome.runtime.openOptionsPage();
  } catch (error) {
    markContextLost(error);
    message(error);
  }
}
$('#options').onclick = openOptions;
$('#connectFolder').onclick = openOptions;
async function saveTitle() {
  if (renaming) return renaming;
  if (!draftTitle) return true;
  const {id, title} = draftTitle;
  if (!id || id !== loadedId) {
    setStatus('Title kept in this panel. Connect the notes folder to save it.', 'alert');
    return false;
  }
  renaming = (async () => {
    try {
      const updated = await rpc('rename', {id, title});
      const entry = updated.find(space => space.id === id);
      const local = spaces.find(space => space.id === id);
      if (entry && local) local.title = entry.title;
      draftTitle = null;
      label();
      return true;
    } catch (error) {
      message(error);
      $('#connectFolder').hidden = false;
      return false;
    }
  })();
  try { return await renaming; }
  finally { renaming = null; }
}

function finishTitleEdit(commit = true) {
  if (titleInput.hidden) return false;
  const title = titleInput.value.trim();
  titleInput.hidden = true;
  titleButton.hidden = false;
  if (!commit || !title) return false;
  const space = spaces[current];
  if (title === (space?.title ?? workspaceTitles[0])) {
    draftTitle = null;
    label();
    return false;
  }
  draftTitle = {id: space?.id ?? null, title};
  label();
  return true;
}

titleButton.onclick = () => {
  if (closing || switching || renaming) return;
  titleInput.value = titleButton.textContent;
  titleInput.hidden = false;
  titleButton.hidden = true;
  titleInput.focus();
  titleInput.select();
};
titleInput.onblur = () => {
  if (finishTitleEdit()) return saveTitle();
};
titleInput.onkeydown = event => {
  if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
  event.preventDefault();
  event.stopPropagation();
  if (finishTitleEdit(event.key === 'Enter')) saveTitle();
  titleButton.focus();
};
function renderMarkdown(source) {
  markdown(source, $('#render'));
}
function setPreview(show) {
  $('#render').hidden = !show;
  text.hidden = show;
  $('#preview').setAttribute('aria-pressed', String(show));
  $('#preview').title = show ? 'Return to editor' : 'Markdown preview';
  if (show) renderMarkdown(text.value);
  else $('#render').replaceChildren();
}
$('#preview').onclick = () => setPreview($('#render').hidden);

const historySections = [...document.querySelectorAll('#historyReview > details')];
for (const section of historySections) {
  section.querySelector('summary').addEventListener('click', event => {
    if (!section.open) return;
    event.preventDefault();
    const other = historySections.find(candidate => candidate !== section);
    other.open = true;
    other.querySelector('summary').focus();
  });
}

$('#history').onclick = async () => {
  $('#menuDialog').close();
  const id = spaces[current]?.id;
  try {
    const view = await rpc('read', {id, base: id === loadedId ? anchor : undefined});
    if (closing || id !== spaces[current]?.id) return;
    historyCurrent = view.content;
    historyEntries = view.history;
    const revisions = $('#revisions');
    revisions.replaceChildren();
    revisions.scrollTop = 0;
    const review = $('#historyReview');
    review.hidden = true;
    $('#revisionDiff').open = true;
    const historyStatus = $('#historyStatus');
    historyStatus.textContent = view.historyUnavailable
      ? 'The previous file contents are unavailable. The next save archives the older diffs.'
      : historyEntries.length ? '' : 'No revisions saved yet.';
    historyStatus.hidden = !historyStatus.textContent;
    selected = null;
    $('#restore').disabled = true;
    $('#changes').textContent = '';
    for (const [index, entry] of historyEntries.entries()) {
      const button = document.createElement('button');
      const edits = diffEdits(entry.diff);
      let summary = '';
      if (edits.length > 1) summary = ` · ${edits.length} changed regions`;
      button.type = 'button';
      const revisionLabel = `Revision ${historyEntries.length - index}`;
      button.textContent = `${revisionLabel} · ${new Date(entry.time).toLocaleString()}${summary}`;
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => {
        let content = historyCurrent;
        for (let i = 0; i <= index; i++) content = applyDiff(content, historyEntries[i].diff);
        selected = {content, spaceId: id, revision: view.space.revision};
        revisions.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        $('#restore').disabled = dirty || selected.content === base;
        $('#comparisonLabel').textContent = `${revisionLabel} → Current note on disk`;
        renderHistoryDiff($('#changes'), selected.content, historyCurrent);
        $('#old').textContent = selected.content;
        review.hidden = false;
        review.scrollTop = 0;
      };
      revisions.append(button);
    }
    revisions.firstElementChild?.click();
    if (!document.querySelector('dialog[open]')) $('#historyDialog').showModal();
  } catch (error) {
    message(error);
  }
};
for (const button of document.querySelectorAll('.dialog-back')) {
  button.onclick = () => {
    button.closest('dialog').close();
    $('#menuDialog').showModal();
  };
}
$('#historyDialog').addEventListener('close', event => {
  if (event.currentTarget.open) return;
  historyEntries = [];
  historyCurrent = '';
  selected = null;
  for (const id of ['#revisions', '#changes', '#old']) $(id).replaceChildren();
});
$('#restore').onclick=()=>{if(selected===null)return;if(dirty){message('Save your draft before restoring a revision.');$('#historyDialog').close();return;}if(selected.spaceId!==spaces[current]?.id||selected.revision!==revision){message('The note changed. Reopen history before restoring.');$('#historyDialog').close();return;}text.value=selected.content;dirty=text.value!==base;$('#historyDialog').close();save(true);};$('#dismiss').onclick=()=>$('#historyDialog').close();chrome.runtime.onMessage.addListener(message => {
  if (message.target !== 'views') return;
  if (message.type === 'folder-reconnected') {
    if (!visible || closing || switching || contextLost) return;
    if (dirty && loadedId) {
      if (!composing && !conflict) save();
    } else {
      load();
    }
  } else if (message.type === 'changed') {
    if (!dirty && !saving) load();
    else if (dirty && message.id === spaces[current]?.id) {
      setStatus('Another view changed this space; your draft is preserved.', 'alert');
    }
  }
});
refreshTimer = setInterval(async () => {
  if (contextLost || !visible || closing || switching || saving || refreshing || (dirty && loadedId)) return;
  refreshing = true;
  try {
    if (!loadedId || !await read()) await load();
  } finally {
    refreshing = false;
  }
}, 3000);
if (!embedded) initializeView();

function clearConflict() {
  conflict = null;
  $('#localDraft').value = '';
  $('#remote').value = '';
  $('#conflictDialog').close();
}
function acceptSavedVersion(value) {
  base = value.content;
  if (!value.external) anchor = base;
  revision = value.space.revision;
}
$('#useRemote').onclick = () => {
  if (!conflict) return;
  clearTimeout(timer);
  acceptSavedVersion(conflict);
  text.value = base;
  dirty = false;
  clearConflict();
  setStatus('Saved', 'success');
};
$('#keepDraft').onclick = () => {
  if (!conflict) return;
  text.value = $('#localDraft').value;
  acceptSavedVersion(conflict);
  dirty = text.value !== base;
  clearConflict();
  setStatus(dirty ? 'Saving merged draft…' : 'Saved', dirty ? 'neutral' : 'success');
  if (dirty) save();
};
$('#cancelConflict').onclick = () => $('#conflictDialog').close();

const fileDialog = $('#fileConflictDialog');
const copyPicker = $('#cloudCopy');
const fileStatus = $('#fileConflictStatus');
let fileReview = null;
let fileReviewRequest = 0;

async function loadFileComparison() {
  const id = spaces[current]?.id;
  const name = copyPicker.value;
  const request = ++fileReviewRequest;
  fileReview = null;
  $('#cloudComparison').hidden = true;
  if (!name) return;
  fileStatus.textContent = 'Reading iCloud copy…';
  try {
    const comparison = await rpc('review-file-conflict', {id, name, base: anchor});
    if (request !== fileReviewRequest || !fileDialog.open) return;
    fileReview = {id, ...comparison};
    $('#cloudCurrent').value = comparison.content;
    $('#cloudAlternate').value = comparison.copy.content;
    $('#cloudMerged').value = comparison.content;
    $('#cloudComparison').hidden = false;
    fileStatus.textContent = '';
  } catch (error) {
    if (request === fileReviewRequest) fileStatus.textContent = error.message;
  }
}

$('#fileConflicts').onclick = async () => {
  $('#menuDialog').close();
  if (!await save()) return;
  const id = spaces[current]?.id;
  if (!id) return;
  fileDialog.showModal();
  const request = ++fileReviewRequest;
  fileStatus.textContent = 'Looking for iCloud copies…';
  $('#cloudCopyLabel').hidden = true;
  $('#cloudComparison').hidden = true;
  $('#metadataCopies').hidden = true;
  try {
    const files = await rpc('file-conflicts', {id});
    if (request !== fileReviewRequest || !fileDialog.open) return;
    hasFileCopies = files.length > 0;
    showFileConflictsButton();
    const metadata = files.filter(file => file.kind === 'metadata');
    const notes = files.filter(file => file.kind === 'note');
    const list = $('#metadataCopies');
    list.replaceChildren();
    list.hidden = metadata.length === 0;
    for (const file of metadata) {
      const item = document.createElement('li');
      item.textContent = 'History copy kept on disk: ' + file.name;
      list.append(item);
    }
    copyPicker.replaceChildren();
    for (const file of notes.sort((a, b) => Number(a.reviewed) - Number(b.reviewed))) {
      const option = document.createElement('option');
      option.value = file.name;
      option.textContent = file.name + (file.reviewed ? ' (reviewed)' : '');
      copyPicker.append(option);
    }
    if (notes.length) {
      $('#cloudCopyLabel').hidden = false;
      await loadFileComparison();
    } else {
      fileStatus.textContent = 'No numbered Markdown copies found. If Finder shows a conflict, keep both versions there first.';
    }
  } catch (error) {
    if (request === fileReviewRequest) fileStatus.textContent = error.message;
  }
};

copyPicker.onchange = loadFileComparison;
async function resolveFileConflict(content) {
  const review = fileReview;
  if (!review || dirty) return;
  const request = ++fileReviewRequest;
  $('#cloudComparison').hidden = true;
  $('#cloudCopyLabel').hidden = true;
  fileStatus.textContent = 'Saving resolution…';
  try {
    await rpc('resolve-file-conflict', {
      id: review.id, name: review.copy.name, hash: review.hash, copyHash: review.copy.hash,
      revision: review.revision, content, base: anchor,
    });
    if (request === fileReviewRequest) fileDialog.close();
    await read();
  } catch (error) {
    if (request !== fileReviewRequest) return;
    fileStatus.textContent = error.message;
    $('#cloudComparison').hidden = false;
    $('#cloudCopyLabel').hidden = false;
  }
}
$('#keepCloudCurrent').onclick = () => resolveFileConflict(fileReview?.content);
$('#useCloudCopy').onclick = () => resolveFileConflict(fileReview?.copy.content);
$('#saveCloudMerge').onclick = () => resolveFileConflict($('#cloudMerged').value);
fileDialog.addEventListener('close', () => {
  if (fileDialog.open) return;
  fileReviewRequest++;
  fileReview = null;
  $('#cloudCurrent').value = $('#cloudAlternate').value = $('#cloudMerged').value = '';
});

async function closePanel() {
  if (!embedded || closing || switching || composing || document.querySelector('dialog[open]')) return;
  closing = true;
  text.readOnly = true;
  try {
    if (saving) await saving;
    if (!await save()) return;
    finishTitleEdit();
    if (!await saveTitle()) return;
    rememberPosition(loadedId);
    await optionalViewState({
      state: {
        active: loadedId,
        preview: !$('#render').hidden,
        positions: [...positions].map(([id, p]) => [id, p.scroll, p.start, p.end]),
      },
    });
    visible = false;
    parent.postMessage('kagenote-close', '*');
  } finally {
    if (visible) {
      closing = false;
      text.readOnly = false;
    }
  }
}
function dismissPanel() {
  const dialog = document.querySelector('dialog[open]');
  if (dialog) dialog.close();
  else closePanel();
}
label();
text.addEventListener('compositionstart', () => { composing = true; clearTimeout(timer); });
text.addEventListener('compositionend', () => { composing = false; if (dirty) timer = setTimeout(save, 500); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    closePanel();
  }
});
document.addEventListener('keydown', event => {
  const shortcut = noteShortcutKey(event);
  if (shortcut === "'" || (shortcut === '/' && embedded)) {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat && !composing) {
      if (shortcut === '/') dismissPanel();
      else toggleEdgeDetection();
    }
    return;
  }
  if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey ||
      event.metaKey || event.shiftKey ||
      !['ArrowLeft', 'ArrowRight'].includes(event.key) ||
      document.querySelector('dialog[open]') || !titleInput.hidden) return;
  const target = event.target;
  if (!event.altKey && (target?.isContentEditable ||
      target?.closest?.('input, textarea, select, [contenteditable], [role="textbox"]'))) return;
  event.preventDefault();
  event.stopPropagation();
  move(event.key === 'ArrowLeft' ? -1 : 1);
}, true);
window.addEventListener('message', event => {
  if (!embedded || event.source !== parent) return;
  if (event.data?.type === 'kagenote-request-hide') {
    if (event.data.hover && (document.querySelector('dialog[open]') ||
        document.activeElement?.closest?.('input, textarea, select, [contenteditable]'))) return;
    if (event.data.hover) closePanel();
    else dismissPanel();
  } else if (event.data?.type === 'kagenote-visibility') {
    const opening = !visible && event.data.visible === true;
    visible = event.data.visible === true;
    if (visible && conflict && !document.querySelector('dialog[open]')) $('#conflictDialog').showModal();
    if (opening) initializeView();
    if (visible && !document.querySelector('dialog[open]')) {
      if (event.data.focus) text.focus();
      else {
        // Focus the panel itself, not the editor, so arrow keys switch workspace instead of moving a caret.
        document.body.tabIndex = -1;
        window.focus();
        document.body.focus({preventScroll: true});
      }
    }
  } else if (event.data?.type === 'kagenote-panel-layout') {
    const root = document.documentElement;
    const {side, bottom, width} = event.data;
    root.style.setProperty('--panel-width', `${Number.isFinite(width) ? width : 360}px`);
    root.style.setProperty('--panel-left', side === 'left' ? '0' : 'auto');
    root.style.setProperty('--panel-right', side === 'left' ? 'auto' : '0');
    root.style.setProperty('--panel-top', bottom ? 'auto' : '0');
    root.style.setProperty('--panel-bottom', bottom ? '0' : 'auto');
    root.classList.add('panel-positioned');
  }
});

if (embedded) {
  let wasOpen = false;
  const dialogs = new MutationObserver(() => {
    const open = Boolean(document.querySelector('dialog[open]'));
    if (open === wasOpen) return;
    wasOpen = open;
    parent.postMessage(open ? 'kagenote-dialog-open' : 'kagenote-dialog-close', '*');
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialogs.observe(dialog, {attributes: true, attributeFilter: ['open']});
  }
  parent.postMessage('kagenote-ready', '*');
}

let themeLoaded = false;
function showEditorTheme(theme) {
  themeLoaded = true;
  document.documentElement.style.colorScheme = theme === 'light' ? 'light' : theme === 'dark' ? 'dark' : 'light dark';
}
async function loadEditorTheme() {
  try {
    const {theme} = await rpc('settings');
    if (!themeLoaded) showEditorTheme(theme);
  } catch (error) {
    // Keep the current preferences if the extension was reloaded.
    if (contextLost && (dirty || draftTitle)) message(error);
  }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) showEditorTheme(changes.settings.newValue?.theme);
});
loadEditorTheme();
