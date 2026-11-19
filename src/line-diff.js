// Edits use zero-based line positions in the original text.
function computeLineEdits(before, after) {
  const changes = Diff.diffArrays(before, after, {timeout: 100});
  if (!changes) return null;
  const edits = [];
  let start = 0;
  let edit;
  for (const change of changes) {
    if (!change.added && !change.removed) {
      start += change.count;
      edit = undefined;
      continue;
    }
    if (!edit) {
      edit = {start, remove: 0, insert: []};
      edits.push(edit);
    }
    if (change.added) edit.insert = change.value;
    else {
      edit.remove = change.count;
      start += change.count;
    }
  }
  return edits;
}

function diff(before, after) {
  const oldLines = before.split('\n');
  const newLines = after.split('\n');
  const edits = computeLineEdits(oldLines, newLines);
  if (edits) return edits;

  // Keep an exact replacement when Myers exceeds the save time budget.
  let start = 0;
  let end = 0;
  while (start < Math.min(oldLines.length, newLines.length) && oldLines[start] === newLines[start]) start++;
  while (end < Math.min(oldLines.length, newLines.length) - start &&
         oldLines[oldLines.length - 1 - end] === newLines[newLines.length - 1 - end]) end++;
  return [{start, remove: oldLines.length - start - end, insert: newLines.slice(start, newLines.length - end)}];
}

function diffEdits(patch) {
  return Array.isArray(patch) ? patch : [patch];
}

function applyDiff(content, patch) {
  const lines = content.split('\n');
  const result = [];
  let cursor = 0;
  let previousStart = -1;
  for (const edit of diffEdits(patch)) {
    if (!edit || !Number.isSafeInteger(edit.start) || !Number.isSafeInteger(edit.remove) ||
        edit.start < cursor || edit.start <= previousStart || edit.remove < 0 ||
        edit.start > lines.length || edit.remove > lines.length - edit.start ||
        !Array.isArray(edit.insert) || edit.insert.some(line => typeof line !== 'string' || line.includes('\n'))) {
      throw Error('Invalid or out-of-bounds history diff.');
    }
    for (; cursor < edit.start; cursor++) result.push(lines[cursor]);
    for (const line of edit.insert) result.push(line);
    cursor += edit.remove;
    previousStart = edit.start;
  }
  for (; cursor < lines.length; cursor++) result.push(lines[cursor]);
  return result.join('\n');
}

function mergeIndependentEdits(base, draft, disk) {
  if (draft === disk || draft === base) return disk;
  if (disk === base) return draft;
  const baseLines = base.split('\n');
  const localEdits = computeLineEdits(baseLines, draft.split('\n'));
  const savedEdits = computeLineEdits(baseLines, disk.split('\n'));
  if (!localEdits || !savedEdits) return null;

  const merged = [];
  let local = 0;
  let saved = 0;
  while (local < localEdits.length && saved < savedEdits.length) {
    const a = localEdits[local];
    const b = savedEdits[saved];
    if (a.start === b.start) {
      if (a.remove !== b.remove || a.insert.length !== b.insert.length ||
          a.insert.some((line, index) => line !== b.insert[index])) return null;
      merged.push(a);
      local++;
      saved++;
    } else if (a.start < b.start) {
      if (a.start + a.remove > b.start) return null;
      merged.push(a);
      local++;
    } else {
      if (b.start + b.remove > a.start) return null;
      merged.push(b);
      saved++;
    }
  }
  return applyDiff(base, merged.concat(localEdits.slice(local), savedEdits.slice(saved)));
}
