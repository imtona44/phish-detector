// Thin fact extractor. When a sensitive field is used, sends the page's facts to the service worker,
// which decides (moment 2) and replaces the page if needed. The page is untrusted: it may try to
// hide the field, break the facts, or change them later.
(() => {
  // <form><input name="getAttribute"> and <img name="title"> shadow the real members of forms and
  // of document. The prototypes' own members can't be shadowed by the page.
  const getAttribute = Element.prototype.getAttribute;
  const querySelector = Document.prototype.querySelector;
  const getTitle = Object.getOwnPropertyDescriptor(Document.prototype, 'title').get;
  const attempt = (fn, fallback) => {
    try {
      return fn();
    } catch {
      return fallback; // one broken fact must not stop the check
    }
  };

  const factsFor = (field) => ({
    title: attempt(() => String(getTitle.call(document)).slice(0, 300), ''),
    headings: attempt(() => [querySelector.call(document, 'h1')].filter(Boolean).map((h) => h.textContent.trim().slice(0, 200)), []),
    formAction: attempt(() => {
      // A button can override where its form is sent.
      const button = field.form && [...HTMLFormElement.prototype.querySelectorAll.call(field.form, '[formaction]')][0];
      return field.form ? (button && getAttribute.call(button, 'formaction')) || getAttribute.call(field.form, 'action') || location.href : null;
    }, null),
  });

  // The real input, also inside shadow roots, open or closed.
  const realTarget = (event) => {
    let el = event.composedPath()[0];
    for (let depth = 0; depth < 20 && el instanceof HTMLElement; depth++) {
      const inner = attempt(() => chrome.dom.openOrClosedShadowRoot(el)?.activeElement, null);
      if (!inner) break;
      el = inner;
    }
    return el;
  };

  // Asked once per field and set of facts: a page may set its title, or turn a text field into a
  // password field, only after the field was first used.
  const asked = new WeakMap();

  const check = (event) => {
    const el = realTarget(event);
    if (!(el instanceof HTMLInputElement) || !attempt(() => globalThis.isSensitiveField(el), true)) return;
    const facts = factsFor(el);
    const key = JSON.stringify(facts);
    if (asked.get(el) === key) return;
    asked.set(el, key);
    const retry = () => asked.delete(el);
    try {
      chrome.runtime.sendMessage({ type: 'sensitive-focus', url: location.href, facts })
        .then((res) => { if (!res || res.error) retry(); })
        .catch(retry);
    } catch {
      retry();
    }
  };

  // Capture on window, registered at document_start before any page script: these listeners run
  // first, so the page can't stop the event before it gets here.
  for (const type of ['focusin', 'keydown', 'input']) window.addEventListener(type, check, { capture: true });
})();
