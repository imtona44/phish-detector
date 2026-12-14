import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavigationCheck } from '../extension/background/navigation.js';
import { createDedupe } from '../extension/background/dedupe.js';

const URL_A = 'https://evil.example/login';
const block = { action: 'block', evidence: [{ code: 'listed', kind: 'hard', params: {} }] };

function setup({ evaluate = async () => block, showBlockPage = async () => {}, currentUrl = async () => URL_A } = {}) {
  const dedupe = createDedupe();
  const shown = [];
  const check = createNavigationCheck({
    dedupe,
    ready: Promise.resolve(),
    isAllowed: async () => false,
    evaluate,
    showBlockPage: async (...args) => {
      shown.push(args);
      return showBlockPage(...args);
    },
    currentUrl,
  });
  return { dedupe, shown, check };
}

test('a throwing list lookup releases the claim, so the next event checks again', async () => {
  const { dedupe, check } = setup({ evaluate: async () => { throw new Error('lists broke'); } });
  await assert.rejects(check(1, URL_A), /lists broke/);
  assert.equal(dedupe.claim(1, URL_A), true, 'claim was released');
});

test('a failed block page is retried once', async () => {
  let calls = 0;
  const { dedupe, shown, check } = setup({
    showBlockPage: async () => {
      if (++calls === 1) throw new Error('tab busy');
    },
  });
  await assert.rejects(check(1, URL_A), /tab busy/);
  assert.equal(shown.length, 2);
  assert.equal(dedupe.claim(1, URL_A), true);
});

test('blocks a listed page', async () => {
  const { shown, check } = setup();
  await check(1, URL_A);
  assert.deepEqual(shown.map(([tabId, url, , moment]) => [tabId, url, moment]), [[1, URL_A, 1]]);
});

test('no block page when the user has already navigated elsewhere', async () => {
  const { dedupe, shown, check } = setup({ currentUrl: async () => 'https://elsewhere.example/' });
  await check(1, URL_A, { verifyTab: true });
  assert.equal(shown.length, 0);
  assert.equal(dedupe.claim(1, URL_A), true, 'a later event for the URL is still checked');
});

test('the tab check ignores the fragment and is skipped before navigation starts', async () => {
  const a = setup({ currentUrl: async () => `${URL_A}#top` });
  await a.check(1, URL_A, { verifyTab: true });
  assert.equal(a.shown.length, 1);
  const b = setup({ currentUrl: async () => 'https://previous-page.example/' });
  await b.check(1, URL_A);
  assert.equal(b.shown.length, 1);
});
