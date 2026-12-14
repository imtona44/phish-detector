// Sites and pages the user chose to open despite a block. storage.session empties when the browser closes.
// A block on one listed page allows only that page; any other block allows the whole host.
import { normalizeUrl } from '../engine/fingerprint.js';

const HOSTS = 'allowedHosts';
const PAGES = 'allowedPages';
const hostOf = (href) => new URL(href).hostname;

async function read(key) {
  return (await chrome.storage.session.get(key))[key] ?? [];
}

export async function isAllowed(href) {
  if ((await read(HOSTS)).includes(hostOf(href))) return true;
  return (await read(PAGES)).includes(normalizeUrl(href));
}

export async function allow(href, scope = 'host') {
  const key = scope === 'page' ? PAGES : HOSTS;
  const value = scope === 'page' ? normalizeUrl(href) : hostOf(href);
  const list = await read(key);
  if (!list.includes(value)) await chrome.storage.session.set({ [key]: [...list, value] });
}

export async function revoke(href) {
  const host = hostOf(href);
  const page = normalizeUrl(href);
  await chrome.storage.session.set({
    [HOSTS]: (await read(HOSTS)).filter((h) => h !== host),
    [PAGES]: (await read(PAGES)).filter((p) => p !== page),
  });
}
