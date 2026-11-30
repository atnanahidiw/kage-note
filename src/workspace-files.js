const workspaceTitles = ['Shodaime', 'Nidaime', 'Sandaime', 'Yondaime', 'Godaime'];
const metadataSuffix = '.workspace.json';
const metadataFile = stem => `.${stem}${metadataSuffix}`;

// Note files are prefixed with their 1-based workspace position, e.g. "1 Shodaime.md",
// so any file browser (including the iOS Files picker, which hides metadata) shows the extension's order.
const positionPrefix = position => `${position + 1} `;
const hasPositionPrefix = (stem, position) => stem.startsWith(positionPrefix(position));

function workspaceStem(title, position) {
  let stem = Array.from(title.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-')
    .trim().replace(/^\.+|[. ]+$/g, '')).slice(0, 50).join('').replace(/[. ]+$/g, '');
  if (!stem) stem = 'KageNote';
  if (Number.isInteger(position)) return positionPrefix(position) + stem;
  if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem)) stem = '_' + stem;
  return stem;
}

function filenameKey(name) {
  return name.normalize('NFC').toLowerCase();
}

function freeWorkspaceStem(title, filenames, position) {
  const taken = new Set(Array.from(filenames, filenameKey));
  const original = workspaceStem(title, position);
  let stem = original;
  for (let index = 2; taken.has(filenameKey(stem + '.md')) ||
      taken.has(filenameKey(metadataFile(stem))) || taken.has(filenameKey(stem + metadataSuffix)); index++) {
    stem = `${original} (${index})`;
  }
  return stem;
}
