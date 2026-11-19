function renderHistoryDiff(changes, before, after) {
  const patch = Diff.structuredPatch('', '', before, after, '', '', {context: 3, timeout: 200});
  if (!patch?.hunks.length) {
    changes.textContent = patch ? 'No changes.' : 'These revisions differ too much to display a diff.';
    return;
  }

  const rows = document.createDocumentFragment();
  function addLine(line, className) {
    const row = document.createElement('span');
    row.className = className;
    row.textContent = line;
    rows.append(row);
  }
  function range(start, length) {
    if (!length) return `${start - 1},0`;
    return length === 1 ? String(start) : `${start},${length}`;
  }
  const classes = {'+': 'added', '-': 'removed'};
  for (const {oldStart, oldLines, newStart, newLines, lines} of patch.hunks) {
    addLine(`@@ -${range(oldStart, oldLines)} +${range(newStart, newLines)} @@`, 'hunk');
    for (const line of lines) addLine(line, classes[line[0]] ?? 'context');
  }
  changes.replaceChildren(rows);
}
