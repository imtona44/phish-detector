import test from 'node:test';
import assert from 'node:assert/strict';
import { BRANDS, officialBrand, brandWords, allOfficialDomains } from '../extension/engine/brands/index.js';

test('every brand is well formed', () => {
  for (const [key, brand] of Object.entries(BRANDS)) {
    assert.match(key, /^[a-z]+$/, `key ${key}`);
    assert.ok(brand.name, `${key} has a name`);
    assert.ok(brand.domains.length > 0, `${key} has domains`);
    for (const d of brand.domains) {
      assert.equal(d, d.toLowerCase(), `${d} is lowercase`);
      assert.ok(!d.startsWith('www.'), `${d} has no www.`);
    }
  }
});

test('no domain belongs to two brands', () => {
  const all = allOfficialDomains();
  assert.equal(new Set(all).size, all.length);
});

test('officialBrand matches domains and their subdomains only', () => {
  assert.equal(officialBrand('login.microsoftonline.com'), 'microsoft');
  assert.equal(officialBrand('www.absher.sa'), 'absher');
  assert.equal(officialBrand('microsoftonline.com.evil.xyz'), null);
  assert.equal(officialBrand('notpaypal.com'), null);
});

test('brandWords adds long official labels but not short ones', () => {
  assert.deepEqual(brandWords('alrajhi', BRANDS.alrajhi), ['alrajhi', 'alrajhibank']);
  const ms = brandWords('microsoft', BRANDS.microsoft);
  assert.ok(ms.includes('microsoftonline'));
  assert.ok(!ms.includes('live'));
});
