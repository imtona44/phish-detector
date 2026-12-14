import { evidenceText, localize } from './messages.js';
import { REPO_URL } from '../config.js';

localize();

const params = new URLSearchParams(location.search);
const url = params.get('url') ?? '';
const moment = params.get('moment');
let evidence = [];
try {
  evidence = JSON.parse(params.get('ev') ?? '[]');
} catch {}
const isWeb = /^https?:/i.test(url);

document.getElementById('intro').hidden = moment !== '2';
const reasons = document.getElementById('reasons');
for (const ev of evidence) {
  const li = document.createElement('li');
  li.textContent = evidenceText(ev); // textContent only: evidence params contain page-supplied text
  reasons.append(li);
}
document.getElementById('address').textContent = url;
document.getElementById('checks').textContent = evidence.map((e) => e.code).join(', ');

const official = evidence.find((e) => e.params?.official)?.params.official;
if (official) {
  const link = document.getElementById('real-site');
  link.textContent = chrome.i18n.getMessage('goToSite', [official]);
  link.href = `https://${official}/`;
  link.hidden = false;
}

// Always go to a new tab page: the blocked page may be in history, so history.back() could land on it again.
document.getElementById('back').addEventListener('click', async () => {
  const tab = await chrome.tabs.getCurrent();
  await chrome.tabs.update(tab.id, { url: 'chrome://newtab/' });
});

const ack = document.getElementById('ack');
const proceed = document.getElementById('proceed');
ack.addEventListener('change', () => {
  proceed.disabled = !ack.checked || !isWeb;
});
proceed.addEventListener('click', async () => {
  if (!ack.checked || !isWeb) return;
  let res = null;
  try {
    res = await chrome.runtime.sendMessage({ type: 'allow', url });
  } catch (e) {
    console.warn('Allowing the site failed', e);
  }
  if (!res?.ok) {
    // Navigating now would only be blocked again; say so instead.
    const error = document.getElementById('allow-error');
    error.textContent = chrome.i18n.getMessage('allowFailed');
    error.hidden = false;
    return;
  }
  location.replace(url);
});

// The report is public: the query string and fragment can hold personal data (tokens, emails).
let host = '';
let address = '';
try {
  const u = new URL(url);
  host = u.hostname;
  address = `${u.origin}${u.pathname}`;
} catch {}
const report = new URL(`${REPO_URL}/issues/new`);
report.search = new URLSearchParams({
  template: 'false-block.yml',
  title: `False block: ${host}`,
  address,
  checks: evidence.map((e) => e.code).join(', '),
}).toString();
document.getElementById('report').href = report.href;
