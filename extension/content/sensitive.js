// Classic script (loaded before content.js) that defines globalThis.isSensitiveField.
// No import/export, so the same file also loads in Node tests.
(() => {
  const AUTOCOMPLETE = /\b(cc-number|cc-csc|one-time-code)\b/;
  const WORDS = new Set(['cvv', 'cvc', 'csc', 'otp', 'mpin', 'pin', 'passcode', 'cardnumber', 'ccnumber', 'cardno']);
  const PHRASES = /card.?number|security.?code|one.?time.?(code|pass|password|pin)|verification.?code/;

  globalThis.isSensitiveField = function isSensitiveField(el) {
    if (el.type === 'password') return true;
    if (AUTOCOMPLETE.test((el.getAttribute('autocomplete') || '').toLowerCase())) return true;
    const labels = [...(el.labels || [])].map((l) => l.textContent);
    // Split camelCase (otpCode, userPin) before lowercasing so each part becomes its own token.
    const raw = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), ...labels].filter(Boolean).join(' ');
    const text = raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
    return PHRASES.test(text) || text.split(/[^a-z0-9]+/).some((token) => WORDS.has(token));
  };
})();
