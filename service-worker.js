// Shows a badge on the toolbar icon when a page looks suspicious.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type !== 'report' || !sender.tab) return;
  const tabId = sender.tab.id;
  const { score } = msg.report;

  chrome.action.setBadgeText({ tabId, text: score >= 40 ? '!' : '' });
  chrome.action.setBadgeBackgroundColor({ tabId, color: score >= 70 ? '#d93025' : '#f29900' });
});
