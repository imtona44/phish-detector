// Moment 1: the check run when a tab navigates. Kept free of chrome.* so it can be unit-tested.
export const isWeb = (url) => /^https?:/i.test(url ?? '');

const withoutHash = (url) => (url ?? '').split('#')[0];

// dedupe: one check per navigation. evaluate(url) → verdict. currentUrl(tabId) → the tab's URL now.
export function createNavigationCheck({ dedupe, ready, isAllowed, evaluate, showBlockPage, currentUrl }) {
  // verifyTab: onCommitted/onUpdated can arrive after the user moved on, so the block page
  // is only shown if the tab is still on the checked URL.
  return async function checkNavigation(tabId, url, { verifyTab = false } = {}) {
    if (!isWeb(url) || !dedupe.claim(tabId, url)) return; // claim before any await
    let blockVerdict = null;
    try {
      await ready;
      if (await isAllowed(url)) return;
      const verdict = await evaluate(url);
      if (verdict.action !== 'block') return;
      if (verifyTab && withoutHash(await currentUrl(tabId)) !== withoutHash(url)) {
        dedupe.forget(tabId); // a later event for this URL (if the tab was just slow to update) checks again
        return;
      }
      blockVerdict = verdict;
      await showBlockPage(tabId, url, verdict, 1);
    } catch (e) {
      // Never leave the claim behind: the other events of this navigation must get to check it.
      dedupe.forget(tabId);
      if (blockVerdict) {
        try {
          await showBlockPage(tabId, url, blockVerdict, 1);
        } catch (retryError) {
          console.warn('Showing the block page failed twice', retryError);
        }
      }
      throw e;
    }
  };
}
