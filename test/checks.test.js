const test = require('node:test');
const assert = require('node:assert');
const { baseDomain, checkUrl } = require('../checks.js');

const reasons = (href) => checkUrl(href).map((f) => f.reason).join(' | ');

test('real brand domains are clean, including secondary ones', () => {
  for (const href of [
    'https://www.paypal.com/signin',
    'https://accounts.google.com/',
    'https://github.com/login',
    'https://login.microsoftonline.com/',
    'https://login.live.com/',
    'https://www.amazon.co.uk/ap/signin',
    'https://steamcommunity.com/login',
  ]) {
    assert.deepStrictEqual(checkUrl(href), [], href);
  }
});

test('unrelated domains are clean, even with brand words inside other words', () => {
  for (const href of ['https://example.com/', 'https://purchase.example.com/', 'https://shop.example.co.uk/']) {
    assert.deepStrictEqual(checkUrl(href), [], href);
  }
});

test('baseDomain handles country suffixes', () => {
  assert.strictEqual(baseDomain('www.example.co.uk'), 'example.co.uk');
  assert.strictEqual(baseDomain('shop.example.com.au'), 'example.com.au');
  assert.strictEqual(baseDomain('a.b.example.com'), 'example.com');
});

test('brand name with a hyphenated extra word: paypal-login.com', () => {
  assert.match(reasons('https://paypal-login.com/'), /Uses the PayPal name/);
});

test('exact brand name on an unlisted ending is only a small bump', () => {
  const findings = checkUrl('https://amazon.nl/');
  assert.strictEqual(findings.length, 1);
  assert.strictEqual(findings[0].points, 15);
});

test('digit swap: paypa1.com', () => {
  assert.match(reasons('https://paypa1.com/login'), /looks like "paypal"/);
});

test('letter combo swap: rnicrosoft.com', () => {
  assert.match(reasons('https://rnicrosoft.com/'), /looks like "microsoft"/);
});

test('one-letter typo: gooogle.com', () => {
  assert.match(reasons('https://gooogle.com/'), /looks like "google"/);
});

test('brand in subdomain: paypal.com.secure-login.xyz', () => {
  assert.match(reasons('https://paypal.com.secure-login.xyz/'), /"paypal" is in the subdomain/);
});

test('raw IP address', () => {
  assert.match(reasons('http://192.168.4.20/login'), /raw IP address/);
});

test('punycode domain', () => {
  assert.match(reasons('https://xn--pypal-4ve.com/'), /punycode/);
});

test('regional official sites are clean', () => {
  for (const href of [
    'https://www.absher.sa/', 'https://www.moi.gov.sa/', 'https://www.alrajhibank.com.sa/',
    'https://www.gcash.com/', 'https://www.maya.ph/', 'https://online.bdo.com.ph/', 'https://www.sss.gov.ph/',
  ]) {
    assert.deepStrictEqual(checkUrl(href), [], href);
  }
});

test('brand without country sites on a foreign ending: roblox.com.et', () => {
  const findings = checkUrl('https://www.roblox.com.et/users/1/profile');
  assert.strictEqual(findings[0].points, 40);
  assert.match(findings[0].reason, /Roblox doesn't use roblox\.com\.et/);
});

test('short brand names other companies share get only a small bump: bdo.com', () => {
  assert.deepStrictEqual(checkUrl('https://bdo.com/').map((f) => f.points), [15]);
});

test('regional fakes', () => {
  assert.match(reasons('https://absher-sa.com/'), /Uses the Absher name/);
  assert.match(reasons('https://gcash-verify.com/'), /Uses the GCash name/);
  assert.match(reasons('https://gca5h.com/'), /looks like "gcash"/);
  assert.match(reasons('https://alrajhibank-sa.com/'), /Uses the Al Rajhi Bank name/);
});

test('look-alike of a long official domain: steamcommunlty.com', () => {
  assert.match(reasons('https://steamcommunlty.com/'), /looks like "steamcommunity"/);
});

test('fake government address', () => {
  assert.match(reasons('https://gov-ph.online/'), /"gov" in its address/);
  const absher = checkUrl('https://absher-gov.com/');
  assert.strictEqual(absher.reduce((s, f) => s + f.points, 0), 65); // gov (30) + Absher name (35)
});

test('ordinary words near short brand names stay clean', () => {
  for (const href of ['https://cash.app/', 'https://maya-beauty.com/']) {
    assert.deepStrictEqual(checkUrl(href), [], href);
  }
});

test('free hosting: only the user-chosen subdomain is checked', () => {
  assert.deepStrictEqual(checkUrl('https://someone.github.io/'), []);
  assert.match(reasons('https://paypal-login.github.io/'), /"paypal" is in the subdomain/);
});

test('@ trick hides the real host', () => {
  assert.match(reasons('https://paypal.com@evil.example/'), /behind an "@"/);
});
