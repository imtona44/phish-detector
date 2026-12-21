import { evaluate } from './evaluate.js';
import * as lists from './lists.js';
import * as allowlist from './allowlist.js';
import { createDedupe } from './dedupe.js';
import { createNavigationCheck, isWeb } from './navigation.js';
import { createEnforcer } from './enforce.js';

const BLOCK_PAGE = chrome.runtime.getURL('ui/block.html');
const EXTENSION_ORIGIN = chrome.runtime.getURL('');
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

// The listeners below all fire for one navigation; claim() lets only the first check it.
const dedupe = createDedupe();
chrome.tabs.onRemoved.addListener((tabId) => dedupe.forget(tabId));

const enforce = createEnforcer({
  isBlockPage: (url) => url.startsWith(BLOCK_PAGE),
  open: (tabId, url) => chrome.tabs.update(tabId, { url }),
  // The document in the tab, not tab.url: that can already show a navigation that hasn't happened.
  committedUrl: async (tabId) => {
    const frame = await chrome.webNavigation.getFrame({ tabId, frameId: 0 }).catch(() => null);
    if (frame) return frame.url;
    return (await chrome.tabs.get(tabId).then(() => true, () => false)) ? '' : null;
  },
  replaceTab: async (tabId, url) => {
    const old = await chrome.tabs.get(tabId).catch(() => null);
    if (!old) return;
    await chrome.tabs.create({ url, active: old.active, index: old.index + 1, windowId: old.windowId });
    chrome.tabs.remove(tabId).catch(() => {});
    // A page can hold its tab open with a "Leave site?" question. Discarding unloads it without asking.
    await new Promise((r) => setTimeout(r, 1000));
    await chrome.tabs.discard(tabId).catch(() => {}); // normally already gone
  },
});

function showBlockPage(tabId, url, verdict, moment) {
  const params = new URLSearchParams({ url, moment: String(moment), ev: JSON.stringify(verdict.evidence) });
  return enforce(tabId, `${BLOCK_PAGE}?${params}`);
}

// ---- Moment 1: before a page loads. Also run on the committed and updated URL, because
// onBeforeNavigate is not guaranteed to fire for the end of a redirect chain or a prerender activation. ----
const checkNavigation = createNavigationCheck({
  dedupe,
  ready,
  isAllowed: (url) => allowlist.isAllowed(url),
  evaluate: (url) => evaluate({ href: url, moment: 1, lists }),
  showBlockPage,
});

const guarded = (fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (e) {
    console.warn('Navigation check failed', e);
  }
};

chrome.webNavigation.onBeforeNavigate.addListener(guarded(async ({ tabId, frameId, url, documentLifecycle }) => {
  if (frameId !== 0 || documentLifecycle === 'prerender') return;
  await checkNavigation(tabId, url);
}));

// ---- Committed: check the final URL, and set the badge (red "!" on a site the user allowed past a block) ----
chrome.webNavigation.onCommitted.addListener(guarded(async ({ tabId, frameId, url, documentLifecycle }) => {
  if (frameId !== 0 || documentLifecycle === 'prerender') return;
  // The block page is open: the next visit must always be re-checked.
  if (url.startsWith(BLOCK_PAGE)) dedupe.forget(tabId);
  await checkNavigation(tabId, url);
  const allowed = isWeb(url) && (await allowlist.isAllowed(url));
  await chrome.action.setBadgeText({ tabId, text: allowed ? '!' : '' });
  if (allowed) await chrome.action.setBadgeBackgroundColor({ tabId, color: '#d93025' });
}));

// Covers prerender activation and any URL change after commit.
chrome.tabs.onUpdated.addListener(guarded(async (tabId, changeInfo) => {
  if (changeInfo.url) await checkNavigation(tabId, changeInfo.url);
}));

// Pages that loaded before the extension started had no events to catch: a link clicked while the
// browser was closed, or tabs already open at install. Checked once per session, whatever started it.
async function checkOpenTabs() {
  if ((await chrome.storage.session.get('openTabsChecked')).openTabsChecked) return;
  await chrome.storage.session.set({ openTabsChecked: true });
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  // A discarded tab has no page; it loads, and is checked, when it's opened.
  await Promise.all(tabs.filter((tab) => !tab.discarded).map((tab) => guarded(checkNavigation)(tab.id, tab.url)));
}
guarded(checkOpenTabs)();

// ---- Messages: moment 2 from content scripts; allow/revoke/status from extension pages ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => {
    console.error(e);
    sendResponse({ error: String(e) });
  });
  return true;
});

// Proceeding past a block on a single reported page allows only that page; anything else allows the host.
async function allowScope(url) {
  const verdict = await evaluate({ href: url, moment: 1, lists });
  const only = verdict.action === 'block' && verdict.evidence.length > 0
    && verdict.evidence.every((e) => e.code === 'listed' && e.params?.match === 'url');
  return only ? 'page' : 'host';
}

async function handle(msg, sender) {
  await ready;
  const fromExtensionPage = sender.url?.startsWith(EXTENSION_ORIGIN);
  switch (msg.type) {
    case 'sensitive-focus': {
      const tabId = sender.tab?.id;
      // Supplied by the browser, not by the page. A window the page wrote itself (about:blank, blob:)
      // has no address of its own; it counts as the site that made it.
      const url = isWeb(sender.url) ? sender.url : `${sender.origin}/`;
      if (tabId == null || !isWeb(url) || (await allowlist.isAllowed(url))) return { action: 'allow' };
      const verdict = await evaluate({ href: url, facts: msg.facts, moment: 2, lists });
      // Not awaited: the answer goes back to a page that is about to be replaced.
      if (verdict.action === 'block') showBlockPage(tabId, url, verdict, 2).catch((e) => console.error('Blocking failed', e));
      return { action: verdict.action };
    }
    case 'allow':
      if (!fromExtensionPage || !isWeb(msg.url)) return { error: 'not allowed' };
      await allowlist.allow(msg.url, await allowScope(msg.url));
      return { ok: true };
    case 'revoke':
      if (!fromExtensionPage || !isWeb(msg.url)) return { error: 'not allowed' };
      await allowlist.revoke(msg.url);
      dedupe.reset(); // the popup reloads the tab right away: that load must be checked
      return { ok: true };
    case 'status': {
      if (!fromExtensionPage) return { error: 'not allowed' };
      const list = lists.status();
      if (!isWeb(msg.url)) return { state: 'unsupported', evidence: [], list };
      if (await allowlist.isAllowed(msg.url)) return { state: 'allowed', evidence: [], list };
      // A real check, as strict as at a password field, but without the page's own content.
      const verdict = await evaluate({ href: msg.url, moment: 2, lists });
      return { state: verdict.action === 'block' ? 'warning' : 'ok', evidence: verdict.evidence, list };
    }
    default:
      return { error: `unknown message ${msg.type}` };
  }
}
