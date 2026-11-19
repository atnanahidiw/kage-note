const workspaceTitles = ['Hokage', 'Kazekage', 'Mizukage', 'Raikage', 'Tsuchikage'];
const metadataSuffix = '.workspace.json';
const metadataFile = stem => `.${stem}${metadataSuffix}`;

function workspaceStem(title) {
  let stem = Array.from(title.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-')
    .trim().replace(/^\.+|[. ]+$/g, '')).slice(0, 50).join('').replace(/[. ]+$/g, '');
  if (!stem) return 'KageNote';
  if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem)) stem = '_' + stem;
  return stem;
}

function filenameKey(name) {
  return name.normalize('NFC').toLowerCase();
}

function freeWorkspaceStem(title, filenames) {
  const taken = new Set(Array.from(filenames, filenameKey));
  const original = workspaceStem(title);
  let stem = original;
  for (let index = 2; taken.has(filenameKey(stem + '.md')) ||
      taken.has(filenameKey(metadataFile(stem))) || taken.has(filenameKey(stem + metadataSuffix)); index++) {
    stem = `${original} (${index})`;
  }
  return stem;
}
