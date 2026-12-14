import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDomain, normalizeUrl, fingerprint, fingerprintAll, sortedUnique, FingerprintSet,
  diff, applyDelta, toBuffer, fromBuffer, sha256Hex, hasScheme,
} from '../extension/engine/fingerprint.js';

test('normalizeUrl edge cases', () => {
  assert.equal(normalizeUrl('evil.com/r?u=http://x.com'), 'evil.com/r?u=http://x.com');
  assert.equal(normalizeUrl('https://evil.com:80/a'), normalizeUrl('http://evil.com/a'));
  assert.equal(normalizeUrl('http://evil.com:443/a'), 'evil.com/a');
  assert.equal(normalizeUrl('https://evil.com//'), 'evil.com');
  assert.equal(normalizeUrl('https://evil.com/a//'), 'evil.com/a');
  assert.equal(hasScheme('HTTP://x'), true);
  assert.equal(hasScheme('x.com/?u=http://y'), false);
});

test('normalization', () => {
  assert.equal(normalizeDomain('WWW.Evil.COM.'), 'evil.com');
  assert.equal(normalizeUrl('HTTP://Www.Evil.com/Login/#top'), 'evil.com/Login');
  assert.equal(normalizeUrl('https://evil.com/'), 'evil.com');
  assert.equal(normalizeUrl('https://evil.com:8443/a?x=1'), 'evil.com:8443/a?x=1');
  assert.equal(normalizeUrl('evil.com/path'), 'evil.com/path');
  assert.equal(normalizeUrl('http://evil.com/login'), normalizeUrl('https://www.evil.com/login/'));
});

test('fingerprints are stable 64-bit values', async () => {
  const a = await fingerprint('evil.com');
  assert.equal(typeof a, 'bigint');
  assert.equal(a, await fingerprint('evil.com'));
  assert.notEqual(a, await fingerprint('evil.co'));
});

test('sets: sorted, unique, searchable', async () => {
  const values = await fingerprintAll(['b.com', 'a.com', 'b.com']);
  assert.equal(values.length, 2);
  assert.ok(values[0] < values[1]);
  const set = new FingerprintSet(values);
  assert.equal(set.has(await fingerprint('a.com')), true);
  assert.equal(set.has(await fingerprint('c.com')), false);
  assert.equal(new FingerprintSet().has(1n), false);
  assert.deepEqual([...sortedUnique([3n, 1n, 3n, 2n])], [1n, 2n, 3n]);
});

test('diff and applyDelta round-trip', () => {
  const base = sortedUnique([1n, 2n, 3n, 4n]);
  const current = sortedUnique([2n, 3n, 5n]);
  const { added, removed } = diff(base, current);
  assert.deepEqual([...added], [5n]);
  assert.deepEqual([...removed], [1n, 4n]);
  assert.deepEqual([...applyDelta(base, added, removed)], [...current]);
});

test('buffers round-trip, including unaligned bytes', async () => {
  const values = sortedUnique([10n, 20n, 2n ** 63n]);
  const buffer = toBuffer(values);
  assert.deepEqual([...fromBuffer(buffer)], [...values]);
  const unaligned = new Uint8Array(buffer.byteLength + 1).subarray(1);
  unaligned.set(new Uint8Array(buffer));
  assert.deepEqual([...fromBuffer(unaligned)], [...values]);
  assert.match(await sha256Hex(buffer), /^[0-9a-f]{64}$/);
});

test('fingerprint is the first 8 bytes of SHA-256, big-endian', async () => {
  // SHA-256("abc") = ba7816bf8f01cfea 414140de5dae2223 …
  assert.equal(await fingerprint('abc'), 0xba7816bf8f01cfean);
});
