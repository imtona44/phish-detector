import test from 'node:test';
import assert from 'node:assert/strict';
import { pageEvidence, containsWord } from '../extension/engine/evidence.js';

const facts = (over = {}) => ({ title: '', headings: [], formAction: null, ...over });
const codes = (f, href) => pageEvidence(f, href).map((e) => e.code);

test('brand named in the title or a heading of a non-brand site', () => {
  assert.deepEqual(codes(facts({ title: 'GCash Login' }), 'https://gcash-verify.com/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ headings: ['Sign in to PayPal'] }), 'https://example.org/'), ['brand-in-page']);
  const [absher] = pageEvidence(facts({ title: 'أبشر - تسجيل الدخول' }), 'https://absher-gov.com/');
  assert.deepEqual(absher.params, { domain: 'absher-gov.com', brand: 'Absher', official: 'absher.sa' });
});

test('brand words inside other words, and the brand on its own sites, are fine', () => {
  assert.deepEqual(codes(facts({ title: 'Purchase history' }), 'https://shop.example.com/'), []);
  assert.deepEqual(codes(facts({ title: 'Google' }), 'https://www.youtube.com/'), []);
});

test('form sending data to another site', () => {
  const [e] = pageEvidence(facts({ formAction: 'https://collector.evil.example/steal' }), 'https://example.org/login');
  assert.equal(e.code, 'form-elsewhere');
  assert.equal(e.params.target, 'collector.evil.example');
  assert.deepEqual(codes(facts({ formAction: '/login' }), 'https://example.org/'), []);
  assert.deepEqual(codes(facts({ formAction: 'https://login.live.com/post' }), 'https://login.microsoftonline.com/'), []);
});

test('a malformed form action is ignored, other evidence survives', () => {
  assert.deepEqual(codes(facts({ title: 'GCash Login', formAction: 'http://' }), 'https://gcash-verify.com/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ formAction: 'https://[bad' }), 'https://example.org/'), []);
  assert.deepEqual(codes(facts({ formAction: 'javascript:void(0)' }), 'https://example.org/'), []);
});

test('trailing dots in hostnames change nothing', () => {
  assert.deepEqual(codes(facts({ title: 'Google' }), 'https://www.youtube.com./'), []);
  assert.deepEqual(codes(facts({ formAction: 'https://example.org./x' }), 'https://example.org/'), []);
});

test('containsWord respects word boundaries in any script', () => {
  assert.equal(containsWord('Chase online', 'Chase'), true);
  assert.equal(containsWord('purchase', 'Chase'), false);
  assert.equal(containsWord('مرحبا أبشر', 'أبشر'), true);
});
