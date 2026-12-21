import test from 'node:test';
import assert from 'node:assert/strict';
import { createDedupe } from '../extension/background/dedupe.js';

const setup = () => {
  let t = 1000;
  const d = createDedupe({ ttlMs: 3000, now: () => t });
  return { d, advance: (ms) => { t += ms; } };
};

test('first claim succeeds, duplicate within ttl is suppressed', () => {
  const { d, advance } = setup();
  assert.equal(d.claim(1, 'https://a.example/'), true);
  advance(2999);
  assert.equal(d.claim(1, 'https://a.example/'), false);
});

test('the same URL is checked again after the ttl (blocked link clicked again)', () => {
  const { d, advance } = setup();
  d.claim(1, 'https://a.example/');
  advance(3000);
  assert.equal(d.claim(1, 'https://a.example/'), true);
});

test('a different url or tab is a separate claim; forget clears a tab', () => {
  const { d } = setup();
  d.claim(1, 'https://a.example/');
  assert.equal(d.claim(1, 'https://b.example/'), true);
  assert.equal(d.claim(2, 'https://a.example/'), true);
  d.forget(2);
  assert.equal(d.claim(2, 'https://a.example/'), true);
});

test('forget makes the same tab+url claimable again immediately', () => {
  const { d } = setup();
  assert.equal(d.claim(1, 'https://a.example/'), true);
  assert.equal(d.claim(1, 'https://a.example/'), false);
  d.forget(1);
  assert.equal(d.claim(1, 'https://a.example/'), true);
});

test('reset() makes every tab checkable again (after an allowed site is revoked)', () => {
  const dedupe = createDedupe({ now: () => 0 });
  dedupe.claim(1, 'https://a.test/');
  dedupe.claim(2, 'https://b.test/');
  dedupe.reset();
  assert.equal(dedupe.claim(1, 'https://a.test/'), true);
  assert.equal(dedupe.claim(2, 'https://b.test/'), true);
});
