import test from 'node:test';
import assert from 'node:assert/strict';
import { domainToASCII, domainToUnicode } from 'node:url';
import { decodePunycode } from '../extension/engine/punycode.js';

test('decodePunycode matches the URL standard decoder', () => {
  for (const name of ['pаypal', 'münchen', 'аррӏе', 'مثال', 'ไทย', '例え', 'bücher-straße', 'ab😀c']) {
    const label = domainToASCII(`${name}.com`).split('.')[0];
    assert.ok(label.startsWith('xn--'), label);
    assert.equal(decodePunycode(label), domainToUnicode(`${label}.com`).split('.')[0], label);
  }
  assert.equal(decodePunycode('xn--pypal-4ve'), 'pаypal');
});

test('decodePunycode rejects malformed labels', () => {
  assert.throws(() => decodePunycode('xn--abc!'));
  assert.throws(() => decodePunycode('xn--9999999999999a'));
});
