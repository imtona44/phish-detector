import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavigationCheck } from '../extension/background/navigation.js';
import { createDedupe } from '../extension/background/dedupe.js';

const URL_A = 'https://evil.example/login';
const block = { action: 'block', evidence: [{ code: 'listed', kind: 'hard', params: {} }] };

function setup({ evaluate = async () => block, showBlockPage = async () => {} } = {}) {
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
  });
  return { dedupe, shown, check };
}

test('a throwing list lookup releases the claim, so the next event checks again', async () => {
  const { dedupe, check } = setup({ evaluate: async () => { throw new Error('lists broke'); } });
  await assert.rejects(check(1, URL_A), /lists broke/);
  assert.equal(dedupe.claim(1, URL_A), true, 'claim was released');
});

test('blocks a listed page', async () => {
  const { shown, check } = setup();
  await check(1, URL_A);
  assert.deepEqual(shown.map(([tabId, url, , moment]) => [tabId, url, moment]), [[1, URL_A, 1]]);
});

test('a blocked address is checked again right away', async () => {
  const { shown, check } = setup();
  await check(1, URL_A);
  await check(1, URL_A);
  assert.equal(shown.length, 2);
});
