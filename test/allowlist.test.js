import test from 'node:test';
import assert from 'node:assert/strict';

let store = {};
globalThis.chrome = {
  storage: {
    session: {
      get: async (key) => (key in store ? { [key]: store[key] } : {}),
      set: async (obj) => { Object.assign(store, obj); },
    },
  },
};
const { isAllowed, allow, revoke } = await import('../extension/background/allowlist.js');
test.beforeEach(() => { store = {}; });

test('allow(page) allows that exact page, with slash or www variants, but not other pages', async () => {
  await allow('https://docs.google.com/forms/fake', 'page');
  assert.equal(await isAllowed('https://docs.google.com/forms/fake'), true);
  assert.equal(await isAllowed('https://docs.google.com/forms/fake/'), true);
  assert.equal(await isAllowed('https://www.docs.google.com/forms/fake'), true);
  assert.equal(await isAllowed('https://docs.google.com/forms/other'), false);
});

test('allow(host) allows any URL on the host', async () => {
  await allow('https://evil.example/a', 'host');
  assert.equal(await isAllowed('https://evil.example/b?x=1'), true);
  assert.equal(await isAllowed('https://other.example/a'), false);
});

test('revoke removes both host and page entries', async () => {
  await allow('https://evil.example/a', 'host');
  await allow('https://evil.example/a', 'page');
  await revoke('https://evil.example/a');
  assert.equal(await isAllowed('https://evil.example/a'), false);
  assert.equal(await isAllowed('https://evil.example/b'), false);
});
