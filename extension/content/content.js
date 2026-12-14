// Thin fact extractor. On the first focus of a sensitive field, sends the page facts to the
// service worker, which decides (moment 2) and redirects the tab if needed.
(() => {
  let asked = false;

  const factsFor = (field) => ({
    title: document.title.slice(0, 300),
    headings: [...document.querySelectorAll('h1, h2')].slice(0, 5).map((h) => h.textContent.trim().slice(0, 200)),
    formAction: field.form ? field.form.getAttribute('action') || location.href : null,
  });

  document.addEventListener('focusin', (event) => {
    const el = event.target;
    if (asked || !(el instanceof HTMLInputElement) || !globalThis.isSensitiveField(el)) return;
    asked = true;
    try {
      chrome.runtime.sendMessage({ type: 'sensitive-focus', url: location.href, facts: factsFor(el) })
        .then((res) => { if (!res || res.error) asked = false; })
        .catch(() => { asked = false; });
    } catch {
      asked = false;
    }
  }, true);
})();
