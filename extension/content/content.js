// Thin fact extractor. On the first focus of each sensitive field, sends the page facts to the
// service worker, which decides (moment 2) and redirects the tab if needed.
(() => {
  // Once per field, not per page: a decoy field focused earlier must not switch the check off.
  const asked = new WeakSet();

  const factsFor = (field) => ({
    title: document.title.slice(0, 300),
    headings: [...document.querySelectorAll('h1, h2')].slice(0, 5).map((h) => h.textContent.trim().slice(0, 200)),
    formAction: field.form ? field.form.getAttribute('action') || location.href : null,
  });

  // Capture on window, registered at document_start before any page script: this listener runs
  // first, so the page can't stop the event before it gets here.
  window.addEventListener('focusin', (event) => {
    const el = event.composedPath()[0]; // the real input, even inside an open shadow root
    if (!(el instanceof HTMLInputElement) || asked.has(el) || !globalThis.isSensitiveField(el)) return;
    asked.add(el);
    const retry = () => asked.delete(el);
    try {
      chrome.runtime.sendMessage({ type: 'sensitive-focus', url: location.href, facts: factsFor(el) })
        .then((res) => { if (!res || res.error) retry(); })
        .catch(retry);
    } catch {
      retry();
    }
  }, { capture: true });
})();
