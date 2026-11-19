function createNoteInput(textarea) {
  const lib = globalThis.KageNoteCodeMirror;
  if (!lib) return textarea;

  const {Compartment, EditorState, EditorView, keymap, history, historyKeymap,
    defaultKeymap, foldGutter, foldKeymap, headingFolds, placeholder} = lib;
  const host = document.createElement('div');
  host.id = 'noteInput';
  const editable = new Compartment();
  let readOnly = false;
  const inputMode = () => [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
  const extensions = [
    history(),
    keymap.of([...foldKeymap, ...defaultKeymap, ...historyKeymap]),
    headingFolds,
    foldGutter({openText: '▾', closedText: '▸'}),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({'aria-label': textarea.getAttribute('aria-label'), spellcheck: 'true'}),
    placeholder(textarea.placeholder),
    EditorView.updateListener.of(update => {
      if (update.docChanged) textarea.dispatchEvent(new Event('input'));
    }),
    EditorView.domEventHandlers({
      compositionstart: () => { textarea.dispatchEvent(new Event('compositionstart')); },
      compositionend: () => { textarea.dispatchEvent(new Event('compositionend')); },
    }),
  ];
  const makeState = doc => EditorState.create({doc, extensions: [...extensions, editable.of(inputMode())]});
  textarea.after(host);
  textarea.hidden = true;
  const view = new EditorView({state: makeState(textarea.value), parent: host});

  return {
    get value() { return view.state.doc.toString(); },
    set value(value) { view.setState(makeState(value)); },
    get readOnly() { return readOnly; },
    set readOnly(value) {
      if (readOnly === value) return;
      readOnly = value;
      view.dispatch({effects: editable.reconfigure(inputMode())});
    },
    get selectionStart() { return view.state.selection.main.from; },
    get selectionEnd() { return view.state.selection.main.to; },
    setSelectionRange(start, end) {
      const length = view.state.doc.length;
      view.dispatch({selection: {anchor: Math.min(start, length), head: Math.min(end, length)}});
    },
    get scrollTop() { return view.scrollDOM.scrollTop; },
    set scrollTop(value) { view.scrollDOM.scrollTop = value; },
    set hidden(value) {
      host.hidden = value;
      if (!value) view.requestMeasure();
    },
    addEventListener(...args) { textarea.addEventListener(...args); },
    focus() { view.focus(); },
  };
}
