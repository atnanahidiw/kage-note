(async () => {
  const invalidated = error => error?.message?.includes('Extension context invalidated');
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
  let frame, modalBackdrop, frameReady = false, visible = false, modalOpen = false;
  let focusOnOpen = false, overFrame = false, previousFocus;
  let hoverTimer, hideTimer;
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

  function updateLayout() {
    if (!frame) return;
    frame.style.left = settings.side === 'left' ? '0' : 'auto';
    frame.style.right = settings.side === 'right' ? '0' : 'auto';
    const atBottom = settings.verticalPosition === 'bottom';
    frame.style.top = atBottom ? 'auto' : '0';
    frame.style.bottom = atBottom ? '0' : 'auto';
    frame.style.width = `min(${settings.width}px,100vw)`;
    frame.style.colorScheme = settings.theme === 'system' ? 'light dark' : settings.theme;
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark.matches);
    frame.style.backdropFilter = dark ? 'blur(10px) contrast(55%)' : 'blur(6px) contrast(32%) brightness(160%)';
    frame.style.borderRadius = '5px';
    frame.style.height = 'calc(100vh * 2 / 3)';
    frame.style.boxShadow = '0 8px 26px #0003';
    if (modalOpen) {
      if (!modalBackdrop) {
        modalBackdrop = document.createElement('div');
        modalBackdrop.style.cssText = 'position:fixed;pointer-events:none';
        shadow.append(modalBackdrop);
      }
      modalBackdrop.style.display = 'block';
      for (const property of ['left', 'right', 'top', 'bottom', 'width', 'height', 'backdropFilter', 'borderRadius', 'boxShadow']) {
        modalBackdrop.style[property] = frame.style[property];
      }
      // A native dialog can only occupy the viewport of its own document.
      Object.assign(frame.style, {
        left: '0', right: '0', top: '0', bottom: '0',
        width: '100vw', height: '100vh',
        backdropFilter: 'none', borderRadius: '0', boxShadow: 'none',
      });
    } else if (modalBackdrop) {
      modalBackdrop.style.display = 'none';
    }
    if (frameReady) {
      frame.contentWindow.postMessage({
        type: 'kagenote-dialog-layout', active: modalOpen,
        side: settings.side, bottom: atBottom, width: settings.width,
      }, origin);
    }
  }

  function notifyVisibility() {
    if (!frameReady) return;
    frame.contentWindow.postMessage({type: 'kagenote-visibility', visible, focus: visible && focusOnOpen}, origin);
  }

  function show(focus = false) {
    clearTimeout(hideTimer);
    const url = editorURL();
    if (!url) return false;
    if (visible) return true;
    if (!visible) previousFocus = document.activeElement;
    if (!frame) {
      frame = document.createElement('iframe');
      frame.title = 'KageNote';
      Object.assign(frame.style, {
        position: 'fixed', zIndex: '1', border: '0', pointerEvents: 'auto',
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
        if (!overFrame && document.activeElement !== host) requestHide(true);
      }, settings.hide);
    }
  }

  function buildZones() {
    clearTimeout(hoverTimer);
    shadow.querySelectorAll('.zone').forEach(zone => zone.remove());
    const {depth, length} = settings;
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
    const key = event.key.toLowerCase();
    if (!settings.chord.includes(key)) return;
    held.add(key);
    if (settings.chord.every(letter => held.has(letter))) {
      clearTimeout(hoverTimer);
      if (visible ? requestHide() : show()) event.preventDefault();
      held.clear();
    }
  }, captureOptions);
  window.addEventListener('keyup', event => held.delete(event.key.toLowerCase()), captureOptions);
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
    modalBackdrop?.remove();
    modalBackdrop = undefined;
    if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
    previousFocus = undefined;
  }

  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    if (event.data === 'kagenote-ready') {
      frameReady = true;
      if (visible) frame.style.display = 'block';
      notifyVisibility();
    } else if (visible && frameReady && (event.data === 'kagenote-dialog-open' || event.data === 'kagenote-dialog-close')) {
      modalOpen = event.data === 'kagenote-dialog-open';
      clearTimeout(hideTimer);
      updateLayout();
    } else if (visible && frameReady && event.data === 'kagenote-close') {
      hideFrame();
    }
  }, listenerOptions);
})().catch(error => {
  if (!error?.message?.includes('Extension context invalidated')) console.error('KageNote could not start:', error);
});
