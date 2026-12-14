import { localize, listAgeText } from './messages.js';

localize();

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const status = await chrome.runtime.sendMessage({ type: 'status', url: tab?.url ?? '' });

const stateEl = document.getElementById('state');
stateEl.textContent = chrome.i18n.getMessage({ ok: 'popupOk', allowed: 'popupAllowed', unsupported: 'popupUnsupported' }[status.state]);
stateEl.className = status.state;

if (status.state === 'allowed') {
  const undo = document.getElementById('undo');
  undo.hidden = false;
  undo.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'revoke', url: tab.url });
    await chrome.tabs.reload(tab.id);
    window.close();
  });
}

document.getElementById('list').textContent = status.list
  ? chrome.i18n.getMessage('popupListAge', [listAgeText(status.list.created), status.list.count.toLocaleString()])
  : chrome.i18n.getMessage('popupListMissing');
