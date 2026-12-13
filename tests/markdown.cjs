const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

class Element {
  children = [];
  attributes = {};
  classList = {add() {}};
  constructor(tag) { this.tag = tag; this.tagName = tag.toUpperCase(); }
  append(...children) {
    for (const child of children) {
      if (child.parent) child.parent.children = child.parent.children.filter(node => node !== child);
      child.parent = this;
      this.children.push(child);
    }
  }
  prepend(child) { this.children.unshift(child); }
  replaceChildren() { this.children = []; }
  get textContent() { return this.text ?? this.children.map(node => node.textContent ?? node.text).join(''); }
  set textContent(text) { this.text = text; }
  setAttribute(name, value) { this.attributes[name] = value; }
}

function render(source, globals = {}) {
  const document = {createElement: tag => new Element(tag), createTextNode: text => ({tag: '#text', text})};
  const root = new Element('article');
  const context = vm.createContext({document, URL, source, root, ...globals});
  vm.runInContext(fs.readFileSync('src/markdown.js', 'utf8'), context);
  vm.runInContext('markdown(source, root)', context);
  return root;
}

test('renders Markdown safely inside a collapsible section', () => {
  const root = render([
    '# Title', '', '- [x] Done', '',
    '| A | B |', '| --- | --- |', '| x | y |', '',
    '```js', '<script>x</script>', '```', '',
    '[bad](javascript:alert) ![photo](https://example.com/image.png)',
  ].join('\n'));
  assert.deepEqual(root.children.map(node => node.tag), ['h1', 'div']);
  const section = root.children[1];
  assert.deepEqual(section.children.map(node => node.tag), ['ul', 'table', 'div', 'p']);
  const paragraph = section.children.at(-1);
  assert(paragraph.children.some(node => node.tag === '#text' && node.text.includes('javascript:')));
  assert(paragraph.children.some(node => node.tag === 'button'));
  assert(!paragraph.children.some(node => node.tag === 'img'));
  const block = section.children[2];
  assert.equal(block.className, 'code-block');
  assert.equal(block.children[0].tag, 'pre');
  assert.equal(block.children[0].textContent, '<script>x</script>');
});

test('copies a fenced block with its whitespace intact and gives feedback', async () => {
  const copies = [];
  const text = '\tleft  \n\n  right';
  const root = render('~~~text\n' + text + '\n~~~\n\n`inline`', {
    navigator: {clipboard: {writeText: async value => copies.push(value)}},
    setTimeout() {}, clearTimeout() {},
  });
  const [block, paragraph] = root.children;
  const [pre, button, status] = block.children;
  assert.equal(button.attributes['aria-label'], 'Copy code');
  assert.equal(pre.textContent, text);
  assert(!paragraph.children.some(node => node.tag === 'button'));
  await button.onclick();
  assert.deepEqual(copies, [text]);
  assert.equal(button.attributes['data-state'], 'copied');
  assert.equal(status.textContent, 'Code copied');
});

test('preview expands parents and folds sections without subheadings by default', () => {
  const root = render('# Parent\nIntro\n## Child\nChild text\n\nPeer\n====\nPeer text');
  const [parent, parentSection, peer, peerSection] = root.children;
  const [intro, child, childSection] = parentSection.children;
  assert.deepEqual([parent.tag, child.tag, peer.tag], ['h1', 'h2', 'h1']);
  assert.equal(intro.textContent, 'Intro');
  assert.equal(parentSection.hidden, false);
  assert.equal(childSection.hidden, true);
  assert.equal(peerSection.hidden, true);
  const parentToggle = parent.children[0];
  const childToggle = child.children[0];
  assert.equal(parentToggle.attributes['aria-expanded'], 'true');
  assert.equal(childToggle.attributes['aria-expanded'], 'false');
  childToggle.onclick();
  assert.equal(childSection.hidden, false);
  assert.equal(childToggle.attributes['aria-expanded'], 'true');
  parentToggle.onclick();
  assert.equal(parentSection.hidden, true);
  assert.equal(parentToggle.attributes['aria-expanded'], 'false');
  parentToggle.onclick();
  assert.equal(parentSection.hidden, false);
  assert.equal(childSection.hidden, false);
  assert.equal(peerSection.hidden, true);
});

test('heading-only preview keeps the empty leaf arrow closed', () => {
  const [a, aSection] = render('# a\n## b\n### c').children;
  const [b, bSection] = aSection.children;
  const [c, cSection] = bSection.children;
  assert.deepEqual([a.textContent, b.textContent, c.textContent], ['a', 'b', 'c']);
  assert.deepEqual([a, b, c].map(heading => heading.children[0].attributes['aria-expanded']),
    ['true', 'true', 'false']);
  assert([aSection, bSection].every(section => !section.hidden));
  assert(cSection.hidden);
  assert(c.children[0].disabled);
});

test('editor fold ranges preserve headings, include subsections, and ignore fenced code', () => {
  const source = [
    '# Parent', 'Intro', '## Child', 'Child text', '',
    '~~~', '# Not a heading', '~~~', '', 'Peer', '====', 'Peer text',
  ].join('\n');
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync('src/vendor/codemirror.js', 'utf8'), context);
  const {EditorState, headingFolds, foldable} = context.KageNoteCodeMirror;
  const state = EditorState.create({doc: source, extensions: [headingFolds]});
  function foldedText(number) {
    const line = state.doc.line(number);
    const range = foldable(state, line.from, line.to);
    return range && state.doc.sliceString(range.from, range.to);
  }

  assert(foldedText(1).includes('## Child'));
  assert.match(foldedText(3), /^\nChild text/);
  assert(!foldedText(1).includes('Peer'));
  assert.equal(foldedText(7), null);
  assert.equal(foldedText(10), '\nPeer text');
  assert.equal(state.doc.toString(), source);
});

test('renders details blocks, nested lists, links inside emphasis and autolinks', () => {
  const root = render([
    '*[workdir](https://example.com/a)*', '',
    '<details>', '<summary><b>projects</b></summary>', '',
    '- [planta](https://example.com/p)', '',
    '- [chrome-ext](https://example.com/c)',
    '  - [unowx](https://example.com/u)',
    '  - <https://example.com/auto#x>', '',
    '</details>',
  ].join('\n'));
  const [para, details] = root.children;
  assert.equal(para.children.find(node => node.tag === 'em').children.find(node => node.tag === 'a').href, 'https://example.com/a');
  assert.equal(details.tag, 'details');
  const [summary, list] = details.children;
  assert.equal(summary.tag, 'summary');
  assert.equal(summary.children.find(node => node.tag === 'strong').textContent, 'projects');
  assert.equal(list.children.length, 2);
  const nested = list.children[1].children.find(node => node.tag === 'ul');
  assert.equal(nested.children.length, 2);
  assert.equal(nested.children[1].children.find(node => node.tag === 'a').href, 'https://example.com/auto#x');
  assert.equal(list.children[0].children.some(node => node.tag === 'input'), false);
});
