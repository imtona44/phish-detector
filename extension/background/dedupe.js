// Suppresses the duplicate events of ONE navigation (beforeNavigate, committed, tabs.onUpdated).
// A claim expires after ttlMs, so revisiting the same URL later is checked again.
export function createDedupe({ ttlMs = 3000, now = () => Date.now() } = {}) {
  const claims = new Map(); // tabId -> { url, at }
  return {
    claim(tabId, url) {
      const prev = claims.get(tabId);
      const t = now();
      if (prev && prev.url === url && t - prev.at < ttlMs) return false;
      claims.set(tabId, { url, at: t });
      return true;
    },
    forget(tabId) {
      claims.delete(tabId);
    },
    reset() {
      claims.clear();
    },
  };
}
