import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnforcer } from '../extension/background/enforce.js';

const BLOCK = 'chrome-extension://x/ui/block.html?url=evil';

// winsAfter: how many attempts the page cancels before the block page gets through.
function setup({ winsAfter = 0, gone = false, openFails = 0 } = {}) {
  const log = { opened: 0, replaced: 0, urls: [] };
  const enforce = createEnforcer({
    isBlockPage: (url) => url.startsWith('chrome-extension://x/ui/block.html'),
    open: async (tabId, url) => {
      log.opened++;
      log.urls.push(url);
      if (log.opened <= openFails) throw new Error('Tabs cannot be edited right now');
    },
    committedUrl: async () => (gone ? null : log.opened > winsAfter ? BLOCK : 'https://evil.example/'),
    replaceTab: async () => { log.replaced++; },
    sleep: async () => {},
  });
  return { enforce, log };
}

test('one attempt is enough when the block page shows', async () => {
  const { enforce, log } = setup();
  await enforce(1, BLOCK);
  assert.deepEqual([log.opened, log.replaced], [1, 0]);
});

test('tries again when the page cancels the block page or the browser refuses', async () => {
  const a = setup({ winsAfter: 2 });
  await a.enforce(1, BLOCK);
  assert.deepEqual([a.log.opened, a.log.replaced], [3, 0]);
  const b = setup({ winsAfter: 1, openFails: 1 });
  await b.enforce(1, BLOCK);
  assert.deepEqual([b.log.opened, b.log.replaced], [2, 0]);
});

test('a browser that never answers does not stop it', async () => {
  let opened = 0;
  const enforce = createEnforcer({
    isBlockPage: (url) => url === BLOCK,
    open: () => { opened++; return new Promise(() => {}); },
    committedUrl: async () => (opened > 1 ? BLOCK : 'https://evil.example/'),
    replaceTab: async () => {},
    sleep: async () => {},
  });
  await enforce(1, BLOCK);
  assert.equal(opened, 2);
});

test('a page that always wins loses its tab', async () => {
  const { enforce, log } = setup({ winsAfter: Infinity });
  await enforce(1, BLOCK);
  assert.equal(log.replaced, 1);
});

test('stops when the tab is closed, and runs once per tab at a time', async () => {
  const a = setup({ gone: true, winsAfter: Infinity });
  await a.enforce(1, BLOCK);
  assert.deepEqual([a.log.opened, a.log.replaced], [1, 0]);
  const b = setup();
  await Promise.all([b.enforce(1, BLOCK), b.enforce(1, BLOCK), b.enforce(1, BLOCK)]);
  assert.equal(b.log.opened, 1);
});
