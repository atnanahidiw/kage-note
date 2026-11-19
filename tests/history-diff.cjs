const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');

function render(before, after) {
  const changes = {replaceChildren(fragment) { this.rows = fragment.rows; }};
  const document = {
    createDocumentFragment: () => ({rows: [], append(row) { this.rows.push(row); }}),
    createElement: () => ({}),
  };
  const context = vm.createContext({document, changes, before, after});
  vm.runInContext(readFileSync('src/vendor/jsdiff.js', 'utf8'), context);
  vm.runInContext(readFileSync('src/history-diff.js', 'utf8'), context);
  vm.runInContext('renderHistoryDiff(changes, before, after)', context);
  return changes;
}

test('history diff groups distant edits and leaves unchanged lines as context', () => {
  const before = Array.from({length: 16}, (_, index) => `Line ${index + 1}`);
  const after = [...before];
  after[1] = 'Changed near the start';
  after[13] = 'Changed near the end';
  const {rows} = render(before.join('\n') + '\n', after.join('\n') + '\n');
  const linesOf = kind => rows.filter(row => row.className === kind).map(row => row.textContent);
  assert.deepEqual(linesOf('hunk'), ['@@ -1,5 +1,5 @@', '@@ -11,6 +11,6 @@']);
  assert.deepEqual(linesOf('removed'), ['-Line 2', '-Line 14']);
  assert.deepEqual(linesOf('added'), ['+Changed near the start', '+Changed near the end']);
  assert(linesOf('context').includes(' Line 3'));
  assert(!linesOf('context').includes(' Line 8'));
});

test('history diff preserves whitespace and marks the missing final newline', () => {
  const {rows} = render('', '<note>  ');
  assert.deepEqual(rows.map(row => row.textContent), [
    '@@ -0,0 +1 @@', '+<note>  ', '\\ No newline at end of file',
  ]);
  assert.equal(render('same\n', 'same\n').textContent, 'No changes.');
});
