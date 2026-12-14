// Classic script (loaded before content.js) that defines globalThis.isSensitiveField.
// No import/export, so the same file also loads in Node tests.
(() => {
  const AUTOCOMPLETE = /\b(cc-number|cc-csc|one-time-code)\b/;
  const WORDS = new Set(['cvv', 'cvc', 'csc', 'otp', 'mpin', 'pin', 'passcode', 'cardnumber', 'ccnumber', 'cardno']);
  const PHRASES = /card.?number|security.?code|one.?time|verification.?code/;

  globalThis.isSensitiveField = function isSensitiveField(el) {
    if (el.type === 'password') return true;
    if (AUTOCOMPLETE.test((el.getAttribute('autocomplete') || '').toLowerCase())) return true;
    const label = el.labels && el.labels[0] ? el.labels[0].textContent : '';
    const text = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), label].filter(Boolean).join(' ').toLowerCase();
    return PHRASES.test(text) || text.split(/[^a-z0-9]+/).some((token) => WORDS.has(token));
  };
})();
