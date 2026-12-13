// DOM-only Markdown rendering: no note text is parsed as HTML.
// A few HTML tags (<details>, <summary>, <b>, <i>, ...) are recognised and rebuilt as DOM nodes.
function markdown(source, root){
  root.replaceChildren();
  blocks(source.replace(/\r\n/g, '\n').split('\n'), root);
  addHeadingToggles(root);
}

const INLINE = /(!?\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)|<((?:https?:\/\/|mailto:)[^\s<>]+)>|<(b|strong|i|em)>(.+?)<\/\5>|`([^`]+)`|\*\*(.+?)\*\*|\*([^*]+)\*)/g;
const LIST_ITEM = /^([ \t]*)([-*+]|\d+\.)[ \t]+(.*)$/;
const DETAILS_OPEN = /^\s*<details(?:\s[^>]*)?>\s*$/i;
const DETAILS_CLOSE = /^\s*<\/details>\s*$/i;
const SUMMARY = /^\s*<summary>(.*?)<\/summary>\s*$/i;

function inline(parent, value, inLink) {
  const re = new RegExp(INLINE.source, 'g');
  let at = 0, m;
  while ((m = re.exec(value))) {
    parent.append(document.createTextNode(value.slice(at, m.index)));
    at = re.lastIndex;
    let el;
    if (m[7]) {
      el = document.createElement('code');
      el.textContent = m[7];
    } else if (m[5] || m[8] || m[9]) {
      el = document.createElement(m[5] ? (/^(b|strong)$/.test(m[5]) ? 'strong' : 'em') : m[8] ? 'strong' : 'em');
      inline(el, m[6] || m[8] || m[9], inLink);
    } else {
      let url;
      try { url = new URL(m[3] || m[4]); } catch {}
      const safe = url && ['http:', 'https:', 'mailto:'].includes(url.protocol);
      if (!safe || (inLink && !m[1].startsWith('!'))) {
        el = document.createTextNode(m[0]);
      } else if (m[4]) {
        el = document.createElement('a');
        el.href = url.href;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        el.textContent = m[4];
      } else if (m[1][0] === '!' && ['http:', 'https:'].includes(url.protocol)) {
        el = document.createElement('button');
        el.type = 'button';
        el.textContent = `Load image: ${m[2] || url.hostname}`;
        el.onclick = () => {
          const img = document.createElement('img');
          img.alt = m[2];
          img.referrerPolicy = 'no-referrer';
          img.src = url.href;
          el.replaceWith(img);
        };
      } else {
        el = document.createElement('a');
        el.href = url.href;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        if (m[2]) inline(el, m[2], true);
        else el.textContent = url.href;
      }
    }
    parent.append(el);
  }
  parent.append(document.createTextNode(value.slice(at)));
}

function indentOf(text) {
  return text.replace(/\t/g, '    ').length;
}

async function copyCode(text) {
  if (navigator.clipboard && document.featurePolicy?.allowsFeature('clipboard-write') !== false) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // The embedded preview may be unable to use the async Clipboard API.
    }
  }
  function writeClipboard(event) {
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
  }
  document.addEventListener('copy', writeClipboard, {once: true});
  try {
    return document.execCommand('copy');
  } finally {
    document.removeEventListener('copy', writeClipboard);
  }
}

function codeBlock(text) {
  const block = document.createElement('div');
  block.className = 'code-block';
  const pre = document.createElement('pre');
  const code = document.createElement('code');
  code.textContent = text;
  pre.append(code);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-code';
  button.title = 'Copy code';
  button.setAttribute('aria-label', button.title);
  const status = document.createElement('span');
  status.className = 'copy-code-status';
  status.setAttribute('role', 'status');
  let resetTimer;
  button.onclick = async () => {
    const copied = await copyCode(text).catch(() => false);
    clearTimeout(resetTimer);
    button.setAttribute('data-state', copied ? 'copied' : 'error');
    button.title = status.textContent = copied ? 'Code copied' : 'Could not copy code';
    resetTimer = setTimeout(() => {
      button.removeAttribute('data-state');
      button.title = 'Copy code';
      status.textContent = '';
    }, 1600);
  };
  block.append(pre, button, status);
  return block;
}

// Builds a (possibly nested) list starting at lines[i]; returns the index after it.
function list(lines, i, parent) {
  const first = lines[i].match(LIST_ITEM);
  const base = indentOf(first[1]);
  const ordered = /\d/.test(first[2]);
  const el = document.createElement(ordered ? 'ol' : 'ul');
  let li = null;
  while (i < lines.length) {
    let j = i;
    while (j < lines.length && !lines[j].trim()) j++; // blank lines do not end a list
    const m = j < lines.length && lines[j].match(LIST_ITEM);
    if (!m) break;
    const indent = indentOf(m[1]);
    if (indent < base) break;
    if (indent > base && li) {
      i = list(lines, j, li);
      continue;
    }
    if (/\d/.test(m[2]) !== ordered) break;
    li = document.createElement('li');
    const task = m[3].match(/^\[([ xX])\](?:\s+(.*)|$)/);
    if (task) {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.disabled = true;
      box.checked = task[1].toLowerCase() === 'x';
      li.append(box);
      inline(li, task[2] ?? '');
    } else {
      inline(li, m[3]);
    }
    el.append(li);
    i = j + 1;
  }
  parent.append(el);
  return i;
}

function blocks(lines, root) {
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^ {0,3}(`{3,}|~{3,})/))) {
      const body = [];
      const close = new RegExp('^ {0,3}' + m[1][0] + '{' + m[1].length + ',}\\s*$');
      i++;
      while (i < lines.length && !close.test(lines[i])) body.push(lines[i++]);
      if (i < lines.length) i++;
      root.append(codeBlock(body.join('\n')));
      continue;
    }
    if (DETAILS_OPEN.test(l)) {
      const open = /\sopen\b/i.test(l), body = [];
      let depth = 1;
      i++;
      while (i < lines.length) {
        if (DETAILS_OPEN.test(lines[i])) depth++;
        else if (DETAILS_CLOSE.test(lines[i]) && --depth === 0) { i++; break; }
        body.push(lines[i++]);
      }
      const details = document.createElement('details'), summary = document.createElement('summary');
      const at = body.findIndex(line => line.trim());
      const found = at >= 0 && body[at].match(SUMMARY);
      if (found) body.splice(at, 1);
      inline(summary, found ? found[1].trim() : 'Details');
      details.open = open;
      details.append(summary);
      blocks(body, details);
      root.append(details);
      continue;
    }
    if ((m = l.match(/^ {0,3}(#{1,6})(?:[ \t]+|$)(.*)$/))) {
      const el = document.createElement('h' + m[1].length);
      inline(el, m[2].replace(/[ \t]+#+[ \t]*$/, '').trim());
      root.append(el);
      i++;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const b = document.createElement('blockquote');
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        const p = document.createElement('p');
        inline(p, lines[i++].replace(/^\s*>\s?/, ''));
        b.append(p);
      }
      root.append(b);
      continue;
    }
    if (i + 1 < lines.length && l.includes('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const table = document.createElement('table');
      const row = (line, tag) => {
        const tr = document.createElement('tr');
        for (const cell of line.replace(/^\s*\||\|\s*$/g, '').split('|')) {
          const td = document.createElement(tag);
          inline(td, cell.trim());
          tr.append(td);
        }
        return tr;
      };
      const head = document.createElement('thead');
      head.append(row(l, 'th'));
      table.append(head);
      i += 2;
      const body = document.createElement('tbody');
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) body.append(row(lines[i++], 'td'));
      table.append(body);
      root.append(table);
      continue;
    }
    if (LIST_ITEM.test(l)) {
      i = list(lines, i, root);
      continue;
    }
    if (!/^ {4}|^\t/.test(l) && /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines[i + 1] ?? '')) {
      const heading = document.createElement(lines[i + 1].trim().startsWith('=') ? 'h1' : 'h2');
      inline(heading, l.trim());
      root.append(heading);
      i += 2;
      continue;
    }
    const p = document.createElement('p');
    inline(p, l);
    root.append(p);
    i++;
  }
}

function addHeadingToggles(root) {
  const ancestors = [];
  const headings = [];
  for (const node of [...root.children]) {
    if (!/^H[1-6]$/.test(node.tagName)) {
      ancestors.at(-1)?.section.append(node);
      continue;
    }

    const level = Number(node.tagName[1]);
    while (ancestors.length && ancestors.at(-1).level >= level) ancestors.pop();
    const parent = ancestors.at(-1);
    const section = document.createElement('div');
    section.id = `${root.id || 'markdown'}-section-${headings.length + 1}`;
    section.className = 'heading-section';
    (parent?.section ?? root).append(node, section);
    if (parent) parent.hasSubheadings = true;
    const heading = {node, section, level, hasSubheadings: false};
    ancestors.push(heading);
    headings.push(heading);
  }

  for (const {node, section, hasSubheadings} of headings) {
    const toggle = document.createElement('button');
    const title = node.textContent.trim();
    toggle.type = 'button';
    toggle.className = 'heading-toggle';
    toggle.setAttribute('aria-controls', section.id);
    function setExpanded(expanded) {
      section.hidden = !expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} ${title || 'section'}`);
    }
    setExpanded(hasSubheadings);
    if (section.children.length) {
      toggle.onclick = () => setExpanded(section.hidden);
      node.onclick = event => {
        if (!event.target.closest?.('a, button, input')) toggle.click();
      };
    } else {
      toggle.disabled = true;
      toggle.setAttribute('aria-label', `${title || 'Section'} has no content to expand`);
    }
    node.prepend(toggle);
    node.classList.add('foldable-heading');
  }
}
