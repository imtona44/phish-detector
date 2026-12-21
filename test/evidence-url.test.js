import test from 'node:test';
import assert from 'node:assert/strict';
import { urlEvidence } from '../extension/engine/evidence.js';

const ev = (href, popular = false) => urlEvidence(href, { popular });
const only = (href, code, kind) => {
  const found = ev(href).filter((e) => e.code === code);
  assert.equal(found.length, 1, `${href} should have ${code}, got ${JSON.stringify(ev(href))}`);
  assert.equal(found[0].kind, kind, `${href} ${code} kind`);
  return found[0];
};

test('official sites produce no evidence', () => {
  for (const href of [
    'https://www.paypal.com/signin', 'https://accounts.google.com/', 'https://login.microsoftonline.com/',
    'https://www.amazon.co.uk/ap/signin', 'https://steamcommunity.com/login', 'https://www.absher.sa/',
    'https://www.gcash.com/', 'https://online.bdo.com.ph/', 'https://www.sss.gov.ph/',
  ]) assert.deepEqual(ev(href), [], href);
});

test('ordinary sites produce no evidence', () => {
  for (const href of [
    'https://example.com/', 'https://purchase.example.com/', 'https://shop.example.co.uk/',
    'https://cash.app/', 'https://maya-beauty.com/', 'https://someone.github.io/',
  ]) assert.deepEqual(ev(href), [], href);
});

test('lookalikes are hard evidence', () => {
  assert.equal(only('https://paypa1.com/login', 'lookalike', 'hard').params.word, 'paypal');
  only('https://rnicrosoft.com/', 'lookalike', 'hard');
  only('https://gooogle.com/', 'lookalike', 'hard');
  only('https://gca5h.com/', 'lookalike', 'hard');
  assert.equal(only('https://steamcommunlty.com/', 'lookalike', 'hard').params.word, 'steamcommunity');
});

test('exact brand name on an unofficial domain', () => {
  const roblox = only('https://www.roblox.com.et/users/1/profile', 'brand-unofficial-domain', 'hard');
  assert.deepEqual(roblox.params, { domain: 'roblox.com.et', brand: 'Roblox', official: 'roblox.com' });
  only('https://amazon.xyz/', 'brand-unofficial-domain', 'risk'); // Amazon has country sites
  only('https://bdo.xyz/', 'brand-unofficial-domain', 'risk'); // short key other companies share
});

test('brands with typos:false ignore one-letter typos but keep homoglyphs', () => {
  assert.deepEqual(ev('https://mobil.se/').filter((e) => e.code === 'lookalike'), []); // ordinary word, not a Mobily typo
  assert.deepEqual(ev('https://shoper.pl/').filter((e) => e.code === 'lookalike'), []);
  only('https://mobi1y.com/', 'lookalike', 'hard'); // homoglyph still applies
  only('https://gooogle.com/', 'lookalike', 'hard'); // typo brands keep typo matching
});

test('brands with country sites only get risk for an unlisted TLD', () => {
  only('https://airbnb.xyz/', 'brand-unofficial-domain', 'risk');
  only('https://airbnb.top/', 'brand-unofficial-domain', 'risk');
});

test('precise official domains, unrelated same-name sites and generic words', () => {
  only('https://paypal.xyz/', 'brand-unofficial-domain', 'hard'); // PayPal has no open-ended country sites
  assert.deepEqual(ev('https://paypal.de/'), []); // listed official domain
  assert.deepEqual(ev('https://kraken.io/'), []); // different company, listed as unrelated
  only('https://kraken.xyz/', 'brand-unofficial-domain', 'hard');
  assert.deepEqual(ev('https://555.co.il/'), []); // too short for homoglyph matching (SSS)
  assert.deepEqual(ev('https://vmessenger.fr/').filter((e) => e.code === 'lookalike'), []); // ordinary word
  only('https://telegram.io/', 'brand-unofficial-domain', 'hard');
});

test('brand in the subdomain is hard evidence, including on shared hosting', () => {
  only('https://paypal.com.secure-login.xyz/', 'brand-in-subdomain', 'hard');
  only('https://paypal-login.github.io/', 'brand-in-subdomain', 'hard');
});

test('brand plus extra words is risk evidence', () => {
  only('https://paypal-login.com/', 'brand-with-words', 'risk');
  only('https://absher-sa.com/', 'brand-with-words', 'risk');
  only('https://alrajhibank-sa.com/', 'brand-with-words', 'risk');
  only('https://gcash-verify.com/', 'brand-with-words', 'risk');
});

test('fake government addresses, IPs and punycode are risk evidence', () => {
  only('https://gov-ph.online/', 'fake-gov', 'risk');
  only('https://absher-gov.com/', 'fake-gov', 'risk');
  only('https://absher-gov.com/', 'brand-with-words', 'risk');
  only('http://192.168.4.20/login', 'ip-host', 'risk');
  only('https://xn--pypal-4ve.com/', 'punycode', 'risk'); // pаypal with a Cyrillic а
});

test('punycode only counts when it mixes scripts or imitates a brand', () => {
  only('https://xn--80ak6aa92e.com/', 'punycode', 'risk'); // аррӏе, all Cyrillic, reads as apple
  only('https://xn--paypl-0qa.com/', 'punycode', 'risk'); // paypál, Latin with an accent
  only('https://xn--secure-pypal-49j.com/', 'punycode', 'risk'); // brand inside a longer label
  only('https://xn--bnk-6cd.com/', 'punycode', 'risk'); // Latin mixed with Cyrillic, no brand
  for (const host of ['مثال.com', 'ไทย.com', '例え.jp', 'münchen.de', 'сайт.рф']) {
    const href = new URL(`https://${host}/`).href; // the browser hands over the xn-- form
    assert.deepEqual(ev(href).filter((e) => e.code === 'punycode'), [], host);
  }
});

test('popular sites skip brand rules', () => {
  assert.deepEqual(ev('https://paypa1.com/', true), []);
  assert.deepEqual(ev('https://www.roblox.com.et/', true), []);
});

test('a trailing dot in the hostname changes nothing', () => {
  assert.deepEqual(ev('https://www.paypal.com./'), []);
  only('https://paypa1.com./', 'lookalike', 'hard');
});

test('a country\'s own gov.xx site is real; gov anywhere else is still a costume', () => {
  for (const host of ['gov.am', 'www.gov.je', 'gov.mb.ca', 'www.gov.bg']) assert.deepEqual(ev(`https://${host}/`), [], host);
  for (const host of ['gov.com', 'gov-ph.online', 'absher-gov.com', 'www.gov.sa.login-check.xyz']) {
    assert.ok(ev(`https://${host}/`).some((e) => e.code === 'fake-gov'), host);
  }
});

test('brand sites with proven ownership are official; unproven endings are not', () => {
  for (const host of ['www.airbnb.ch', 'www.hsbc.com.hk', 'www.google.com.sa', 'www.amazon.sa']) assert.deepEqual(ev(`https://${host}/`), [], host);
  for (const host of ['www.roblox.com.et', 'roblox.com.bz', 'roblox.ly', 'paypal.xyz']) only(`https://${host}/`, 'brand-unofficial-domain', 'hard');
});

test('free website builders: each customer name is its own site', () => {
  only('https://paypal-login.weebly.com/', 'brand-in-subdomain', 'hard');
  only('https://metamask-wallet.godaddysites.com/', 'brand-in-subdomain', 'hard');
  for (const href of ['https://www.weebly.com/login', 'https://my-bakery.weebly.com/', 'https://glitch.me/']) assert.deepEqual(ev(href), [], href);
});

test('ordinary subdomains are not brand claims; copied addresses and free hosting are', () => {
  for (const host of ['booking.hotelsantacaterina.it', 'visa.educationmalaysia.gov.my', 'visa.immigration.gov.lk', 'visa.gov.bd', 'visa.gov.ng',
    'github.mycompany.com', 'slack.mycompany.com', 'zoom.smallcollege.edu', 'google.mycompany.com', 'steam.gamingclub.org', 'bdo.co.uk']) {
    assert.deepEqual(ev(`https://${host}/`), [], host);
  }
  only('https://paypal.com.account-check.xyz/', 'brand-in-subdomain', 'hard');
  only('https://github.com.verify-login.top/', 'brand-in-subdomain', 'hard');
  only('https://gcash-rewards.weebly.com/', 'brand-in-subdomain', 'hard');
  only('https://paypal.my-shop.xyz/', 'brand-in-subdomain', 'risk');
});

test('gov.xx on an ending anyone can register is still a costume', () => {
  for (const host of ['gov.cc', 'irs.gov.cc', 'irs.gov.ai']) only(`https://${host}/`, 'fake-gov', 'risk');
});

test('mixed-language names are fine as long as each word is in one script', () => {
  const puny = (label) => new URL(`https://${label}.com/`).hostname;
  for (const label of ['it-компания', 'online-магазин', 'applebaum-küche']) assert.deepEqual(ev(`https://${puny(label)}/`), [], label);
  only(`https://${puny('раураl')}/`, 'punycode', 'risk');
  only(`https://${puny('аррӏе-login')}/`, 'punycode', 'risk');
});

test('restricted endings need the country part: .ac alone is open to anyone', () => {
  only('https://paypal.ac/', 'brand-unofficial-domain', 'hard');
  assert.deepEqual(ev('https://visa.ac.uk/'), []);
  assert.deepEqual(ev('https://mtdrelmbs.pnb.bank.in/'), []);
});

test('free hosting: distinctive names block on open, everyday words wait for a sensitive field', () => {
  for (const host of ['steam-carpet-cleaning.blogspot.com', 'villa-booking.weebly.com', 'apple-pie-recipes.blogspot.com', 'zoom-photography.myshopify.com',
    'chase-family.weebly.com', 'github-stats.vercel.app', 'google-maps-demo.netlify.app']) {
    assert.ok(ev(`https://${host}/`).every((e) => e.kind === 'risk'), host);
  }
  for (const host of ['paypal-login.weebly.com', 'gcash-promo.vercel.app', 'coinbase-help.blogspot.co.uk']) only(`https://${host}/`, 'brand-in-subdomain', 'hard');
});

test('a service name counts unless it is the usual way to set that service up', () => {
  for (const host of ['login.microsoftonline.account-verify.xyz', 'accounts.google.account-verify.xyz', 'appleid.apple.account-verify.xyz',
    'chase.account-verify.xyz', 'capitalone.account-verify.xyz', 'mastercard.account-verify.xyz']) only(`https://${host}/`, 'brand-in-subdomain', 'risk');
  only('https://www.linkedin.com.ezproxy.hs-smalltown.de/', 'brand-in-subdomain', 'risk'); // a library proxy
});

test('swapped letters are caught inside longer names too', () => {
  for (const host of ['paypa1-login.com', 'paypa1.weebly.com', 'rnicrosoft-login.weebly.com', 'secure-arnazon.top']) only(`https://${host}/`, 'lookalike', 'hard');
});

test('school endings excuse everyday words, not impersonation', () => {
  only('https://roblox.edu.pl/', 'brand-unofficial-domain', 'hard');
  only('https://paypal-login.edu.pl/', 'brand-with-words', 'risk');
  assert.deepEqual(ev('https://bpi.ac.th/'), []);
});

test('company test servers and booking or visa businesses are ordinary', () => {
  for (const host of ['github.dev.mycompany.com', 'slack.dev.mycompany.com', 'google.dev.mycompany.com', 'online-booking.myhotel.com', 'www.booking.myhotel.com',
    'secure-booking.villarosa.it', 'villarosa-booking.com', 'hotel-booking.de', 'china-visa.com']) {
    assert.ok(ev(`https://${host}/`).every((e) => e.kind === 'risk'), host);
    if (/booking|visa/.test(host)) assert.deepEqual(ev(`https://${host}/`), [], host);
  }
  only('https://booking.com.guest-check.xyz/', 'brand-in-subdomain', 'hard');
  only('https://booking.xyz/', 'brand-unofficial-domain', 'risk');
  only('https://paypal-login.app.github.dev/', 'brand-in-subdomain', 'hard'); // anyone can publish there
});
