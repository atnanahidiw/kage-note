// DOM-only Markdown rendering: no note text is parsed as HTML.
function markdown(source, root){
  root.replaceChildren();
  function inline(parent, value){
    const re=/(!?\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;let at=0,m;
    while((m=re.exec(value))){parent.append(document.createTextNode(value.slice(at,m.index)));let el;if(m[4]){el=document.createElement('code');el.textContent=m[4];}else if(m[5]||m[6]){el=document.createElement(m[5]?'strong':'em');el.textContent=m[5]||m[6];}else {let url;try{url=new URL(m[3]);}catch{}const safe=url&&['http:','https:','mailto:'].includes(url.protocol);if(!safe){el=document.createTextNode(m[0]);}else if(m[1][0]==='!'&&['http:','https:'].includes(url.protocol)){el=document.createElement('button');el.type='button';el.textContent=`Load image: ${m[2]||url.hostname}`;el.onclick=()=>{const img=document.createElement('img');img.alt=m[2];img.referrerPolicy='no-referrer';img.src=url.href;el.replaceWith(img);};}else{el=document.createElement('a');el.href=url.href;el.target='_blank';el.rel='noopener noreferrer';el.textContent=m[2];}}parent.append(el);at=re.lastIndex;}parent.append(document.createTextNode(value.slice(at)));
  }
  const lines=source.replace(/\r\n/g,'\n').split('\n');let i=0;
  while(i<lines.length){let l=lines[i];if(!l.trim()){i++;continue;}let m;if((m=l.match(/^ {0,3}(`{3,}|~{3,})/))){const pre=document.createElement('pre'),code=document.createElement('code'),body=[];const close=new RegExp('^ {0,3}'+m[1][0]+'{'+m[1].length+',}\\s*$');i++;while(i<lines.length&&!close.test(lines[i]))body.push(lines[i++]);if(i<lines.length)i++;code.textContent=body.join('\n');pre.append(code);root.append(pre);continue;}if((m=l.match(/^ {0,3}(#{1,6})(?:[ \t]+|$)(.*)$/))){const el=document.createElement('h'+m[1].length);inline(el,m[2].replace(/[ \t]+#+[ \t]*$/,'').trim());root.append(el);i++;continue;}if(/^\s*>/.test(l)){const b=document.createElement('blockquote');while(i<lines.length&&/^\s*>/.test(lines[i])){const p=document.createElement('p');inline(p,lines[i++].replace(/^\s*>\s?/,''));b.append(p);}root.append(b);continue;}if(i+1<lines.length&&l.includes('|')&&/^\s*\|?\s*:?-{3,}/.test(lines[i+1])){const table=document.createElement('table');function row(line,tag){const tr=document.createElement('tr');for(const cell of line.replace(/^\s*\||\|\s*$/g,'').split('|')){const td=document.createElement(tag);inline(td,cell.trim());tr.append(td);}return tr;}const head=document.createElement('thead');head.append(row(l,'th'));table.append(head);i+=2;const body=document.createElement('tbody');while(i<lines.length&&lines[i].includes('|')&&lines[i].trim())body.append(row(lines[i++],'td'));table.append(body);root.append(table);continue;}if(/^\s*(?:[-*+]\s+|\d+\.\s+)/.test(l)){const ordered=/^\s*\d+\./.test(l),list=document.createElement(ordered?'ol':'ul');while(i<lines.length&&(m=lines[i].match(ordered?/^\s*\d+\.\s+(.*)/:/^\s*[-*+]\s+(.*)/))){const li=document.createElement('li'),task=m[1].match(/^\[([ xX])\]\s*(.*)/);if(task){const box=document.createElement('input');box.type='checkbox';box.disabled=true;box.checked=task[1].toLowerCase()==='x';li.append(box);inline(li,task[2]);}else inline(li,m[1]);list.append(li);i++;}root.append(list);continue;}if (!/^ {4}|^\t/.test(l) && /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines[i+1] ?? '')) {
      const heading = document.createElement(lines[i+1].trim().startsWith('=') ? 'h1' : 'h2');
      inline(heading, l.trim());
      root.append(heading);
      i += 2;
      continue;
    }
    const p=document.createElement('p');inline(p,l);root.append(p);i++;}
  addHeadingToggles(root);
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
