const params = new URLSearchParams(location.search);
const tabId = Number(params.get('tab'));
document.getElementById('speech').textContent =
  `Thy retainer is forbidden entry to ${params.get('label') || 'this page'}.`;
const button = document.getElementById('summon');
button.onclick = async () => {
  button.disabled = true;
  try { await chrome.runtime.sendMessage({target: 'worker', op: 'open-window', tabId}); } catch {}
  window.close();
};
button.focus();
// Let the worker restore the toolbar button once the popup closes.
addEventListener('pagehide', () => { chrome.runtime.sendMessage({target: 'worker', op: 'popup-closed', tabId}).catch(() => {}); });
