// Thin fact extractor. When a sensitive field is used, sends the page's facts to the service worker,
// which decides (moment 2) and replaces the page if needed. The page is untrusted: it may try to
// hide the field, break the facts, or change them later.
(() => {
  // <form><input name="getAttribute"> and <img name="title"> shadow the real members of forms and
  // of document. The prototypes' own members can't be shadowed by the page.
  const getAttribute = Element.prototype.getAttribute;
  const querySelector = Document.prototype.querySelector;
  const getTitle = Object.getOwnPropertyDescriptor(Document.prototype, 'title').get;
  const getElements = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, 'elements').get;
  const getActiveElement = Object.getOwnPropertyDescriptor(Document.prototype, 'activeElement').get;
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
    // Everywhere the form can send its data: its own action, and each button that overrides it.
    formActions: attempt(() => {
      const form = field.form;
      if (!form) return [];
      const buttons = [...getElements.call(form)].map((el) => getAttribute.call(el, 'formaction')).filter(Boolean);
      // One per address: a pile of decoy buttons must not push the real one off the end.
      const host = (to) => attempt(() => new URL(to, location.href).host, to);
      return [...new Map([getAttribute.call(form, 'action') || location.href, ...buttons].map((to) => [host(to), to.slice(0, 500)])).values()].slice(0, 200);
    }, []),
  });

  // The real input, also inside shadow roots, open or closed.
  const realField = (el) => {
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

  const check = (start) => {
    const el = realField(start);
    if (!(el instanceof HTMLInputElement) || !attempt(() => globalThis.isSensitiveField(el), true)) return;
    const facts = factsFor(el);
    const key = JSON.stringify(facts);
    if (asked.get(el) === key) return;
    asked.set(el, key);
    const retry = () => asked.delete(el);
    try {
      chrome.runtime.sendMessage({ type: 'sensitive-focus', url: location.href, facts })
        // After a block too: if the page is somehow still here, the next use must be checked again.
        .then((res) => { if (res?.action !== 'allow') retry(); })
        .catch(retry);
    } catch {
      retry();
    }
  };

  // Capture on window, registered at document_start before any page script: this listener runs first,
  // so the page can't stop the event before it gets here.
  const onUse = (event) => check(event.composedPath()[0]);
  const listen = () => {
    for (const type of ['focusin', 'keydown', 'input']) window.addEventListener(type, onUse, { capture: true });
  };
  listen();
  // document.open() removes every listener, ours included; it also replaces the root element.
  new MutationObserver(listen).observe(document, { childList: true });
  // And without relying on events at all: which field is in use right now?
  setInterval(() => {
    if (!document.hidden) check(attempt(() => getActiveElement.call(document), null));
  }, 500);
})();
