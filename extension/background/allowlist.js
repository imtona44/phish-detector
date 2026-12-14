// Sites the user chose to open despite a block. storage.session empties when the browser closes.
const KEY = 'allowedHosts';
const hostOf = (href) => new URL(href).hostname;

async function hosts() {
  return (await chrome.storage.session.get(KEY))[KEY] ?? [];
}

export async function isAllowed(href) {
  return (await hosts()).includes(hostOf(href));
}

export async function allow(href) {
  const list = await hosts();
  if (!list.includes(hostOf(href))) await chrome.storage.session.set({ [KEY]: [...list, hostOf(href)] });
}

export async function revoke(href) {
  await chrome.storage.session.set({ [KEY]: (await hosts()).filter((h) => h !== hostOf(href)) });
}
