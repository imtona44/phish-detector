// Shows the block page and makes sure it is really there. One tabs.update isn't enough: a page that
// answers instantly can commit after it, and a hostile page can cancel it by navigating somewhere.
// So: keep asking until the block page has committed, and if a page keeps winning, open the block
// page in a new tab and close the hostile one. Kept free of chrome.* so it can be unit-tested.
//
// open(tabId, blockUrl)         navigate the tab to the block page
// committedUrl(tabId)           the URL of the document the tab shows now, or null if the tab is gone
// replaceTab(tabId, blockUrl)   open the block page in a new tab, close this one
export function createEnforcer({ open, committedUrl, replaceTab, isBlockPage, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const active = new Map(); // tabId -> the block page it must end up on

  // The block page normally commits within 100 ms; checks are quick at first, then patient enough
  // for a slow computer. Then the next attempt.
  const WAITS = [40, 60, 100, 200, 400];
  const ATTEMPTS = 4;

  async function shown(tabId) {
    for (const ms of WAITS) {
      await sleep(ms);
      const url = await committedUrl(tabId);
      if (url === null || isBlockPage(url)) return true;
    }
    return false;
  }

  return async function enforce(tabId, blockUrl) {
    if (active.has(tabId)) { // already working on this tab: just make it the newest verdict
      active.set(tabId, blockUrl);
      return;
    }
    active.set(tabId, blockUrl);
    try {
      for (let i = 0; i < ATTEMPTS; i++) {
        // Not awaited: the browser's answer can fail (the tab is being dragged) or never come.
        // What counts is what the tab shows.
        Promise.resolve(open(tabId, active.get(tabId))).catch((e) => console.warn('Opening the block page failed', e));
        if (await shown(tabId)) return;
      }
      await replaceTab(tabId, active.get(tabId));
    } finally {
      active.delete(tabId);
    }
  };
}
