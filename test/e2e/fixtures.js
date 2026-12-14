import { test as base, chromium } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION = fileURLToPath(new URL('../../extension', import.meta.url));
export const PORT = 8765;
export const site = (host, page) => `http://${host}:${PORT}/${page}`;
export const newUserDataDir = () => mkdtemp(path.join(tmpdir(), 'phish-e2e-'));

// Playwright's bundled Chromium is required: Chrome and Edge removed side-loading flags.
export function launch(userDataDir) {
  return chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      '--host-resolver-rules=MAP * 127.0.0.1, EXCLUDE localhost',
      '--disable-features=HttpsUpgrades',
    ],
  });
}

export async function serviceWorker(context) {
  return context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker');
}

export async function useLists(context, which) {
  const sw = await serviceWorker(context);
  await sw.evaluate(async (url) => {
    await chrome.storage.local.set({ listBaseUrl: url });
    await globalThis.updateListsNow();
  }, `http://127.0.0.1:${PORT}/lists/${which}/`);
}

export const test = base.extend({
  context: async ({}, use) => {
    const context = await launch(await newUserDataDir());
    await useLists(context, 'good');
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    await use((await serviceWorker(context)).url().split('/')[2]);
  },
});
export const expect = test.expect;

// Waits for the block page to appear (a blocked page may commit briefly before it replaces it).
export async function waitForBlockPage(page, timeout = 2000) {
  const wait = () => page.waitForURL(/\/ui\/block\.html/, { timeout, waitUntil: 'commit' });
  try {
    await wait();
  } catch (e) {
    if (!/ERR_ABORTED/.test(String(e))) throw e;
    await wait();
  }
}

export async function expectBlocked(page, url) {
  await page.goto(url).catch(() => {}); // the redirect interrupts this navigation
  await waitForBlockPage(page);
}
