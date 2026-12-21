import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/content/sensitive.js';

const field = ({ type = 'text', name = '', id = '', placeholder = '', autocomplete = '', aria = '', label = '' } = {}) => ({
  type, name, id, placeholder,
  getAttribute: (n) => ({ autocomplete, 'aria-label': aria })[n] ?? null,
  labels: label ? [{ textContent: label }] : [],
});

test('sensitive fields', () => {
  for (const f of [
    field({ type: 'password' }),
    field({ autocomplete: 'cc-number' }),
    field({ autocomplete: 'one-time-code' }),
    field({ name: 'cardNumber' }),
    field({ id: 'cvv' }),
    field({ placeholder: 'Enter your MPIN' }),
    field({ label: 'Verification code' }),
    field({ aria: 'PIN' }),
    field({ name: 'otpCode' }),
    field({ name: 'ccNumber' }),
    field({ name: 'cardNo' }),
    field({ name: 'OTPCode' }),
    field({ id: 'userPin' }),
    field({ label: 'One-time password' }),
    field({ name: 'password' }), // a password field shown as text (a "show password" toggle)
    field({ id: 'user_passwd' }),
    field({ name: 'pwd' }),
    field({ name: 'login[pass]' }),
    field({ name: 'userPass' }),
    field({ name: 'cc_number' }),
    field({ placeholder: 'Card no.' }),
    { ...field(), labels: [{ textContent: 'Your details' }, { textContent: 'Card number' }] },
  ]) assert.equal(globalThis.isSensitiveField(f), true, JSON.stringify(f));
});

test('ordinary fields', () => {
  for (const f of [
    field({ name: 'email' }),
    field({ name: 'search' }),
    field({ id: 'shipping' }),
    field({ placeholder: 'Spinner speed' }),
    field({ label: 'One time offer' }),
    field({ name: 'passport' }),
    field({ name: 'compass' }), // whole words only
  ]) {
    assert.equal(globalThis.isSensitiveField(f), false, JSON.stringify(f));
  }
});

test('"pass" counts as a field name, not as a word in a label', () => {
  assert.equal(globalThis.isSensitiveField(field({ name: 'pass' })), true);
  assert.equal(globalThis.isSensitiveField(field({ label: 'Bus pass' })), false);
  assert.equal(globalThis.isSensitiveField(field({ placeholder: 'Card note' })), false);
});
