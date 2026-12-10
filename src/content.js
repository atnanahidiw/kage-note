(async () => {
  const invalidated = error => error?.message?.includes('Extension context invalidated');
  // Autofill and password managers send key events without a key value; treat them as no key.
  const keyName = event => typeof event.key === 'string' ? event.key.toLowerCase() : '';
  let extensionId, origin, settings;
  try {
    extensionId = chrome.runtime?.id;
    if (!extensionId) return;
    origin = new URL(chrome.runtime.getURL('/')).origin;
    const result = await chrome.runtime.sendMessage({target: 'worker', op: 'settings'});
    if (chrome.runtime?.id !== extensionId) return;
    if (!result?.value) throw Error(result?.error || 'Could not load settings.');
    settings = result.value;
  } catch (error) {
    if (invalidated(error) || !chrome.runtime?.id) return;
    throw error;
  }
  const listeners = new AbortController();
  const listenerOptions = {signal: listeners.signal};
  const captureOptions = {...listenerOptions, capture: true};
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  let frame, panelBackdrop, frameReady = false, visible = false, modalOpen = false;
  let focusOnOpen = false, overFrame = false, previousFocus;
  let hoverTimer, hideTimer, chordToggled = false;
  const held = new Set();
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const shadow = host.attachShadow({mode: 'closed'});
  document.documentElement.append(host);

  function editorURL() {
    if (listeners.signal.aborted) return null;
    try {
      if (chrome.runtime?.id === extensionId && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('src/editor.html');
      }
    } catch (error) {
      if (!invalidated(error)) throw error;
    }
    listeners.abort();
    hideFrame();
    held.clear();
    host.remove();
    return null;
  }

  function updateFrameClip() {
    const left = settings.side === 'left';
    const atBottom = settings.verticalPosition === 'bottom';
    const sideInset = `max(0px, 100% - ${settings.width}px)`;
    const verticalInset = 'calc(100% / 3)';
    // Keep the editor viewport and the blur layer stable while a dialog opens.
    // Clipping also lets the host page receive pointer events outside the closed panel.
    frame.style.clipPath = modalOpen ? 'none' :
      `inset(${atBottom ? verticalInset : '0'} ${left ? sideInset : '0'} ${atBottom ? '0' : verticalInset} ${left ? '0' : sideInset} round 5px)`;
  }

  function updateLayout() {
    if (!frame) return;
    const left = settings.side === 'left';
    const atBottom = settings.verticalPosition === 'bottom';
    updateFrameClip();
    frame.style.colorScheme = settings.theme === 'system' ? 'light dark' : settings.theme;
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark.matches);
    Object.assign(panelBackdrop.style, {
      left: left ? '0' : 'auto', right: left ? 'auto' : '0',
      top: atBottom ? 'auto' : '0', bottom: atBottom ? '0' : 'auto',
      width: `min(${settings.width}px, 100%)`, height: 'calc(100% * 2 / 3)',
      backdropFilter: dark ? 'blur(10px) contrast(55%)' : 'blur(6px) contrast(32%) brightness(160%)',
    });
    if (frameReady) {
      frame.contentWindow.postMessage({
        type: 'kagenote-panel-layout',
        side: settings.side, bottom: atBottom, width: settings.width,
      }, origin);
    }
  }

  function notifyVisibility() {
    if (!frameReady) return;
    // Move keyboard focus into the panel so its shortcuts (arrows switch workspace) work right away.
    if (visible && !modalOpen) frame.focus({preventScroll: true});
    frame.contentWindow.postMessage({type: 'kagenote-visibility', visible, focus: visible && focusOnOpen}, origin);
  }

  function show(focus = false) {
    clearTimeout(hideTimer);
    const url = editorURL();
    if (!url) return false;
    if (visible) return true;
    if (!visible) previousFocus = document.activeElement;
    if (!frame) {
      panelBackdrop = document.createElement('div');
      panelBackdrop.style.cssText = 'position:absolute;pointer-events:none;display:none;border-radius:5px;box-shadow:0 8px 26px #0003';
      shadow.append(panelBackdrop);
      frame = document.createElement('iframe');
      frame.title = 'KageNote';
      Object.assign(frame.style, {
        position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '1',
        border: '0', pointerEvents: 'auto',
        colorScheme: 'light dark', background: 'transparent',
      });
      frame.src = url;
      frame.addEventListener('mouseenter', () => { overFrame = true; clearTimeout(hideTimer); });
      frame.addEventListener('mouseleave', () => { overFrame = false; scheduleHide(); });
      updateLayout();
      shadow.append(frame);
    }
    visible = true;
    focusOnOpen = focus;
    frame.style.display = frameReady ? 'block' : 'none';
    notifyVisibility();
    return true;
  }

  function requestHide(hover = false) {
    clearTimeout(hideTimer);
    clearTimeout(hoverTimer);
    if (!visible || !editorURL()) return false;
    if (!frameReady) {
      hideFrame();
      return true;
    }
    frame.contentWindow.postMessage({type: 'kagenote-request-hide', hover}, origin);
    return true;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    if (visible && !modalOpen && !overFrame) {
      hideTimer = setTimeout(() => {
        if (!overFrame) requestHide(true);
      }, settings.hide);
    }
  }

  function buildZones() {
    clearTimeout(hoverTimer);
    shadow.querySelectorAll('.zone').forEach(zone => zone.remove());
    const {depth, length} = settings;
    if (settings.edgeEnabled === false) return;
    for (const position of settings.zones) {
      const [vertical, horizontal] = position.split('-');
      const zone = document.createElement('div');
      zone.className = 'zone';
      zone.style.cssText = 'position:fixed;pointer-events:auto';
      if (vertical === 'middle') {
        Object.assign(zone.style, {[horizontal]: '0', top: '50%', transform: 'translateY(-50%)',
          width: depth + 'px', height: length + 'px'});
      } else {
        Object.assign(zone.style, {[vertical]: '0', width: length + 'px', height: depth + 'px'});
        if (horizontal === 'center') Object.assign(zone.style, {left: '50%', transform: 'translateX(-50%)'});
        else zone.style[horizontal] = '0';
      }
      zone.addEventListener('mouseenter', () => {
        clearTimeout(hideTimer);
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => show(), settings.hover);
      });
      zone.addEventListener('mouseleave', () => { clearTimeout(hoverTimer); scheduleHide(); });
      shadow.prepend(zone);
    }
  }

  buildZones();
  systemDark.addEventListener('change', updateLayout, listenerOptions);
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (listeners.signal.aborted || sender.id !== extensionId || sender.tab) return;
    if (message?.type === 'settings-changed') {
      settings = message.settings;
      held.clear();
      updateLayout();
      buildZones();
      return;
    }
    if (message?.type !== 'toggle') return;
    if (visible ? requestHide() : show(true)) reply(true);
  });
  window.addEventListener('blur', () => held.clear(), listenerOptions);
  window.addEventListener('focusin', event => {
    held.clear();
    if (event.target !== host) scheduleHide();
  }, listenerOptions);
  window.addEventListener('pointerdown', event => {
    if (visible && event.target !== host && editorURL()) scheduleHide();
  }, captureOptions);
  window.addEventListener('compositionstart', () => held.clear(), captureOptions);
  window.addEventListener('keydown', event => {
    if (!event.isTrusted || event.isComposing || event.repeat) return;
    if (event.key === 'Escape' && visible) { requestHide(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey ||
        event.composedPath().some(el => el.isContentEditable || el.matches?.('input,textarea,select,[role=textbox],[role=combobox]'))) {
      held.clear();
      return;
    }
    const key = keyName(event);
    const watched = [settings.chord, settings.edgeDisableChord, settings.edgeEnableChord];
    if (!key || !watched.some(chord => chord?.includes(key))) return;
    held.add(key);
    const complete = chord => Array.isArray(chord) && chord.includes(key) && chord.every(letter => held.has(letter));
    const edgeEnabled = complete(settings.edgeEnableChord) ? true : complete(settings.edgeDisableChord) ? false : null;
    if (edgeEnabled !== null) {
      // Edge shortcut: undo any panel toggle the page chord just made if the two chords overlap.
      if (chordToggled) visible ? requestHide() : show();
      chordToggled = false;
      clearTimeout(hoverTimer);
      held.clear();
      event.preventDefault();
      chrome.runtime.sendMessage({target: 'worker', op: 'set-edge', enabled: edgeEnabled}).catch(() => {});
      return;
    }
    if (complete(settings.chord)) {
      clearTimeout(hoverTimer);
      chordToggled = visible ? requestHide() : show();
      if (chordToggled) event.preventDefault();
    }
  }, captureOptions);
  window.addEventListener('keyup', event => {
    held.delete(keyName(event));
    chordToggled = false;
  }, captureOptions);
  function hideFrame() {
    const restoreFocus = document.activeElement === host;
    clearTimeout(hoverTimer);
    clearTimeout(hideTimer);
    visible = false;
    overFrame = false;
    modalOpen = false;
    frameReady = false;
    frame?.remove();
    frame = undefined;
    panelBackdrop?.remove();
    panelBackdrop = undefined;
    if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
    previousFocus = undefined;
  }

  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    if (event.data === 'kagenote-ready') {
      frameReady = true;
      updateLayout();
      if (visible) frame.style.display = panelBackdrop.style.display = 'block';
      notifyVisibility();
    } else if (visible && frameReady && (event.data === 'kagenote-dialog-open' || event.data === 'kagenote-dialog-close')) {
      modalOpen = event.data === 'kagenote-dialog-open';
      clearTimeout(hideTimer);
      updateFrameClip();
    } else if (visible && frameReady && event.data === 'kagenote-close') {
      hideFrame();
    }
  }, listenerOptions);
})().catch(error => {
  if (!error?.message?.includes('Extension context invalidated')) console.error('KageNote could not start:', error);
});
