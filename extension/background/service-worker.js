import { evaluate } from './evaluate.js';
import * as lists from './lists.js';
import * as allowlist from './allowlist.js';

const BLOCK_PAGE = chrome.runtime.getURL('ui/block.html');
const EXTENSION_ORIGIN = chrome.runtime.getURL('');
const isWeb = (url) => /^https?:/i.test(url ?? '');
const ready = lists.init().catch((e) => console.error('Loading lists failed', e));

// ---- List updates: every 3 hours, and shortly after install/startup ----
function scheduleUpdates() {
  chrome.alarms.create('update-lists', { delayInMinutes: 0.1, periodInMinutes: 180 });
}
chrome.runtime.onInstalled.addListener(scheduleUpdates);
chrome.runtime.onStartup.addListener(scheduleUpdates);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'update-lists') updateLists();
});

async function updateLists() {
  await ready;
  try {
    await lists.update();
  } catch (e) {
    console.warn('List update failed; keeping the current list.', e);
  }
}
globalThis.updateListsNow = updateLists; // used by the end-to-end tests

function showBlockPage(tabId, url, verdict, moment) {
  const params = new URLSearchParams({ url, moment: String(moment), ev: JSON.stringify(verdict.evidence) });
  return chrome.tabs.update(tabId, { url: `${BLOCK_PAGE}?${params}` });
}

// ---- Moment 1: before a page loads ----
chrome.webNavigation.onBeforeNavigate.addListener(async ({ tabId, frameId, url }) => {
  if (frameId !== 0 || !isWeb(url)) return;
  await ready;
  if (await allowlist.isAllowed(url)) return;
  const verdict = await evaluate({ href: url, moment: 1, lists });
  if (verdict.action === 'block') await showBlockPage(tabId, url, verdict, 1);
});

// ---- Badge: red "!" while on a site the user allowed past a block ----
chrome.webNavigation.onCommitted.addListener(async ({ tabId, frameId, url }) => {
  if (frameId !== 0) return;
  const allowed = isWeb(url) && (await allowlist.isAllowed(url));
  await chrome.action.setBadgeText({ tabId, text: allowed ? '!' : '' });
  if (allowed) await chrome.action.setBadgeBackgroundColor({ tabId, color: '#d93025' });
});

// ---- Messages: moment 2 from content scripts; allow/revoke/status from extension pages ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => {
    console.error(e);
    sendResponse({ error: String(e) });
  });
  return true;
});

async function handle(msg, sender) {
  await ready;
  const fromExtensionPage = sender.url?.startsWith(EXTENSION_ORIGIN);
  switch (msg.type) {
    case 'sensitive-focus': {
      const tabId = sender.tab?.id;
      if (tabId == null || !isWeb(msg.url) || (await allowlist.isAllowed(msg.url))) return { action: 'allow' };
      const verdict = await evaluate({ href: msg.url, facts: msg.facts, moment: 2, lists });
      if (verdict.action === 'block') await showBlockPage(tabId, msg.url, verdict, 2);
      return { action: verdict.action };
    }
    case 'allow':
      if (!fromExtensionPage || !isWeb(msg.url)) return { error: 'not allowed' };
      await allowlist.allow(msg.url);
      return { ok: true };
    case 'revoke':
      if (!fromExtensionPage || !isWeb(msg.url)) return { error: 'not allowed' };
      await allowlist.revoke(msg.url);
      return { ok: true };
    case 'status': {
      if (!fromExtensionPage) return { error: 'not allowed' };
      const state = !isWeb(msg.url) ? 'unsupported' : (await allowlist.isAllowed(msg.url)) ? 'allowed' : 'ok';
      return { state, list: lists.status() };
    }
    default:
      return { error: `unknown message ${msg.type}` };
  }
}
