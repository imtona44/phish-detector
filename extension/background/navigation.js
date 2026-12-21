// Moment 1: the check run when a tab navigates. Kept free of chrome.* so it can be unit-tested.
export const isWeb = (url) => /^https?:/i.test(url ?? '');

// dedupe: one check per navigation. evaluate(url) → verdict. showBlockPage(tabId, url, verdict, moment).
export function createNavigationCheck({ dedupe, ready, isAllowed, evaluate, showBlockPage }) {
  return async function checkNavigation(tabId, url) {
    if (!isWeb(url) || !dedupe.claim(tabId, url)) return; // claim before any await
    try {
      await ready;
      if (await isAllowed(url)) return;
      const verdict = await evaluate(url);
      if (verdict.action !== 'block') return;
      // The tab isn't compared with the URL first. It would look like good manners when someone has
      // already moved on, but a page can change its own address (history.replaceState, a script
      // redirect) to look like that and escape.
      await showBlockPage(tabId, url, verdict, 1);
      dedupe.forget(tabId); // a blocked address is checked every time, even seconds later
    } catch (e) {
      dedupe.forget(tabId); // never leave the claim behind: the navigation's other events get to check it
      throw e;
    }
  };
}
