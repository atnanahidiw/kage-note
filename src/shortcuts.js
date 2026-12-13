function noteShortcutModifier() {
  return /^mac/i.test(navigator.userAgentData?.platform || navigator.platform) ? 'Meta' : 'Control';
}

function noteShortcutKey(event) {
  if (!event.isTrusted || event.defaultPrevented || event.isComposing || event.altKey) return;
  if (event.key !== '/' && event.key !== "'") return;
  const primary = noteShortcutModifier() === 'Meta' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (primary) return event.key;
}
