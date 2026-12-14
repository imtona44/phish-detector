// Classic script (loaded before content.js) that defines globalThis.isSensitiveField.
// No import/export, so the same file also loads in Node tests.
(() => {
  const AUTOCOMPLETE = /\b(cc-number|cc-csc|one-time-code)\b/;
  const WORDS = new Set(['cvv', 'cvc', 'csc', 'otp', 'mpin', 'pin', 'passcode', 'cardnumber', 'ccnumber', 'cardno', 'password', 'passwd', 'pwd', 'pass']);
  const PHRASES = /card.?number|cc.?number|card.?no|security.?code|one.?time.?(code|pass|password|pin)|verification.?code/;

  globalThis.isSensitiveField = function isSensitiveField(el) {
    if (el.type === 'password') return true;
    if (AUTOCOMPLETE.test((el.getAttribute('autocomplete') || '').toLowerCase())) return true;
    const labels = [...(el.labels || [])].map((l) => l.textContent);
    const raw = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), ...labels].filter(Boolean).join(' ');
    // Check the unsplit form (keeps compounds like ccnumber, cardno) and the camelCase-split form
    // (splits otpCode, userPin, OTPCode into words). A token from either form counts.
    const split = raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');
    return [raw, split].some((form) => {
      const text = form.toLowerCase();
      return PHRASES.test(text) || text.split(/[^a-z0-9]+/).some((token) => WORDS.has(token));
    });
  };
})();
