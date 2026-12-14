import { localize, listAgeText, evidenceText } from './messages.js';

localize();

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
let status = null;
try {
  status = await chrome.runtime.sendMessage({ type: 'status', url: tab?.url ?? '' });
} catch (e) {
  console.warn('Status check failed', e);
}
// No answer or an error: say the page can't be checked rather than suggest it's fine.
const STATES = { ok: 'popupOk', warning: 'popupWarning', allowed: 'popupAllowed', unsupported: 'popupUnsupported' };
const state = STATES[status?.state] ? status.state : 'unsupported';

const stateEl = document.getElementById('state');
stateEl.textContent = chrome.i18n.getMessage(STATES[state]);
stateEl.className = state;

if (state === 'warning') {
  const list = document.getElementById('warnings');
  for (const ev of status.evidence ?? []) {
    const li = document.createElement('li');
    li.textContent = evidenceText(ev); // textContent only: evidence params can contain page-supplied text
    list.append(li);
  }
  list.hidden = false;
}

if (state === 'allowed') {
  const undo = document.getElementById('undo');
  undo.hidden = false;
  undo.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'revoke', url: tab.url });
    await chrome.tabs.reload(tab.id);
    window.close();
  });
}

document.getElementById('list').textContent = status?.list
  ? chrome.i18n.getMessage('popupListAge', [listAgeText(status.list.updated), status.list.count.toLocaleString()])
  : chrome.i18n.getMessage('popupListMissing');
