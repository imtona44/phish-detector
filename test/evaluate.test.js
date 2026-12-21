import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../extension/background/evaluate.js';

const fakeLists = ({ listed = [], domainListed = [], popular = [] } = {}) => ({
  isListed: async (href) => (listed.includes(href) ? 'url' : domainListed.includes(href) ? 'domain' : null),
  isPopular: async (host) => popular.includes(host),
});
const facts = { title: 'أبشر - تسجيل الدخول', headings: [], formActions: ['/submit'] };

test('impersonation blocks at moment 1', async () => {
  const v = await evaluate({ href: 'https://www.roblox.com.et/', moment: 1, lists: fakeLists() });
  assert.equal(v.action, 'block');
  assert.equal(v.evidence[0].code, 'brand-unofficial-domain');
});

test('risk-only site loads, then blocks at moment 2', async () => {
  const lists = fakeLists();
  assert.equal((await evaluate({ href: 'https://absher-gov.com/login', moment: 1, lists })).action, 'allow');
  const v = await evaluate({ href: 'https://absher-gov.com/login', facts, moment: 2, lists });
  assert.equal(v.action, 'block');
  assert.deepEqual(v.evidence.map((e) => e.code).sort(), ['brand-in-page', 'brand-with-words', 'fake-gov']);
});

test('a listed page blocks even on a popular, official host', async () => {
  const href = 'https://docs.google.com/forms/fake';
  const v = await evaluate({ href, moment: 1, lists: fakeLists({ listed: [href], popular: ['docs.google.com'] }) });
  assert.equal(v.action, 'block');
  assert.equal(v.evidence[0].code, 'listed');
  assert.equal(v.evidence[0].params.match, 'url');
});

test('a domain-level list match is reported as match domain', async () => {
  const href = 'https://evil.example/x';
  const v = await evaluate({ href, moment: 1, lists: fakeLists({ domainListed: [href] }) });
  assert.equal(v.action, 'block');
  assert.equal(v.evidence[0].params.match, 'domain');
});

test('hard evidence blocks at moment 2 too', async () => {
  const v = await evaluate({ href: 'https://www.roblox.com.et/', facts, moment: 2, lists: fakeLists() });
  assert.equal(v.action, 'block');
});

test('a form posting to a popular site is not evidence', async () => {
  const lists = fakeLists({ popular: ['shop.bigplatform.example'] });
  const at = (formAction) => evaluate({ href: 'https://tiny-store.example/pay', facts: { title: 'Checkout', headings: [], formActions: [formAction] }, moment: 2, lists });
  assert.equal((await at('https://shop.bigplatform.example/cart')).action, 'allow');
  const v = await at('https://collector.evil.example/x');
  assert.equal(v.action, 'block');
  assert.deepEqual(v.evidence.map((e) => e.code), ['form-elsewhere']);
});

test('popular sites never block at moment 2 without a list match', async () => {
  const v = await evaluate({ href: 'https://mobile.de/login', facts, moment: 2, lists: fakeLists({ popular: ['mobile.de'] }) });
  assert.equal(v.action, 'allow');
});
