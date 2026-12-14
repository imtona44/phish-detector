import test from 'node:test';
import assert from 'node:assert/strict';
import { registrableDomain, hostLevels, isIp, isSharedHosting, publicSuffix } from '../extension/engine/domain.js';

test('registrable domains, including country suffixes and shared hosting', () => {
  const cases = [
    ['www.example.com', 'example.com'],
    ['a.b.example.co.uk', 'example.co.uk'],
    ['www.roblox.com.et', 'roblox.com.et'],
    ['online.bdo.com.ph', 'bdo.com.ph'],
    ['www.sss.gov.ph', 'sss.gov.ph'],
    ['someone.github.io', 'someone.github.io'],
    ['WWW.Example.COM.', 'example.com'],
    ['co.uk', null],
    ['192.168.1.1', '192.168.1.1'],
    ['listed-phish.test', 'listed-phish.test'],
  ];
  for (const [host, want] of cases) assert.equal(registrableDomain(host), want, host);
});

test('wildcard and exception rules', () => {
  assert.equal(publicSuffix('foo.bar.ck'), 'bar.ck');
  assert.equal(registrableDomain('www.ck'), 'www.ck');
});

test('host levels run from the full host down to the registrable domain', () => {
  assert.deepEqual(hostLevels('a.b.evil.com'), ['a.b.evil.com', 'b.evil.com', 'evil.com']);
  assert.deepEqual(hostLevels('evil.com'), ['evil.com']);
  assert.deepEqual(hostLevels('10.0.0.1'), ['10.0.0.1']);
});

test('IP detection', () => {
  assert.equal(isIp('192.168.4.20'), true);
  assert.equal(isIp('[::1]'), true);
  assert.equal(isIp('example.com'), false);
});

test('shared hosting comes from the PSL private section', () => {
  assert.equal(isSharedHosting('github.io'), true);
  assert.equal(isSharedHosting('pages.dev'), true);
  assert.equal(isSharedHosting('co.uk'), false);
  assert.equal(isSharedHosting('com'), false);
});
