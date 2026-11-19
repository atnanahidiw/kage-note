import {foldService} from '@codemirror/language';
import {parser} from '@lezer/markdown';

export {Compartment, EditorState} from '@codemirror/state';
export {EditorView, keymap, placeholder} from '@codemirror/view';
export {defaultKeymap, history, historyKeymap} from '@codemirror/commands';
export {foldGutter, foldKeymap, foldable} from '@codemirror/language';

const rangesByDocument = new WeakMap();
function getHeadingRanges(doc) {
  const existing = rangesByDocument.get(doc);
  if (existing) return existing;

  const ranges = new Map();
  const open = [];
  function finish(section, to) {
    if (to > section.from) ranges.set(section.lineStart, {from: section.from, to});
  }

  const root = parser.parse(doc.toString()).topNode;
  for (let node = root.firstChild; node; node = node.nextSibling) {
    const match = /^(?:ATX|Setext)Heading([1-6])$/.exec(node.name);
    if (!match) continue;
    const level = Number(match[1]);
    const lineStart = doc.lineAt(node.from).from;
    while (open.length && open.at(-1).level >= level) finish(open.pop(), lineStart - 1);
    open.push({level, lineStart, from: doc.lineAt(node.to).to});
  }
  for (const section of open) finish(section, doc.length);
  rangesByDocument.set(doc, ranges);
  return ranges;
}

export const headingFolds = foldService.of((state, lineStart) => getHeadingRanges(state.doc).get(lineStart) ?? null);
