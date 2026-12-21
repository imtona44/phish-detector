import { test, expect, expectBlocked, waitForBlockPage, site, launch, newUserDataDir, useLists } from './fixtures.js';
import assert from 'node:assert/strict';

test('impersonation domain is blocked before the page loads', async ({ page }) => {
  await expectBlocked(page, site('www.roblox.com.et', 'profile.html'));
  await expect(page.locator('#reasons')).toContainText('pretending to be Roblox');
  await expect(page.locator('#real-site')).toHaveAttribute('href', 'https://roblox.com/');
});

test('lookalike domain is blocked', async ({ page }) => {
  await expectBlocked(page, site('paypa1.com', 'profile.html'));
  await expect(page.locator('#reasons')).toContainText('looks like PayPal');
});

test('suspicious site loads, then blocks when the password field is clicked', async ({ page }) => {
  await page.goto(site('absher-gov.com', 'login.html'));
  await expect(page.locator('h1')).toHaveText('تسجيل الدخول');
  await page.locator('#password').click();
  await waitForBlockPage(page);
  await expect(page.locator('#intro')).toBeVisible();
  await expect(page.locator('#reasons')).toContainText('Absher');
});

test('a listed page on a trusted host is blocked; other pages there load', async ({ page }) => {
  await expectBlocked(page, site('www.shopee.ph', 'forms/fake.html'));
  await expect(page.locator('#reasons')).toContainText('list of reported phishing sites');
  await page.goto(site('www.shopee.ph', 'other.html'));
  await expect(page.locator('h1')).toHaveText('An ordinary page');
});

test('a listed domain is blocked', async ({ page }) => {
  await expectBlocked(page, site('listed-phish.test', 'other.html'));
});

test('an official site is never blocked, even at the password field', async ({ page }) => {
  await page.goto(site('www.shopee.ph', 'amazon-login.html'));
  await page.locator('#password').click();
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/amazon-login\.html/);
});

test('proceed is remembered until the browser closes', async () => {
  const dir = await newUserDataDir();
  const url = site('www.roblox.com.et', 'profile.html');

  let context = await launch(dir);
  await useLists(context, 'good');
  let page = await context.newPage();
  await expectBlocked(page, url);
  await page.locator('#risk summary').click();
  await expect(page.locator('#proceed')).toBeDisabled();
  await page.locator('#ack').check();
  await page.locator('#proceed').click();
  await page.waitForURL(/^http:.*profile\.html/);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Kelcius');
  await context.close();

  context = await launch(dir); // same profile, fresh browser session
  await useLists(context, 'good'); // starts the extension and waits until its lists are loaded
  page = await context.newPage();
  await expectBlocked(page, url);
  await context.close();
});

test('a corrupted list update is rejected and the previous list stays', async ({ context, page }) => {
  await useLists(context, 'bad');
  await expectBlocked(page, site('www.shopee.ph', 'forms/fake.html')); // still the good list
  await page.goto(site('only-in-bad.test', 'other.html'));
  await expect(page.locator('h1')).toHaveText('An ordinary page');
});

test('popup shows the list status', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/ui/popup.html`);
  await expect(page.locator('#list')).toContainText('4 sites');
});

test('a redirect chain ending on an impersonation domain is blocked', async ({ page }) => {
  const target = site('www.roblox.com.et', 'profile.html');
  await page.goto(site('short.test', 'redirect?to=' + encodeURIComponent(target))).catch(() => {});
  await waitForBlockPage(page);
  await expect(page.locator('#reasons')).toContainText('pretending to be Roblox');
});

test('a repeat visit to a blocked page is blocked again', async ({ page }) => {
  const url = site('paypa1.com', 'profile.html');
  await expectBlocked(page, url);
  await page.goto(url).catch(() => {});
  await waitForBlockPage(page);
  await expect(page.locator('#reasons')).toContainText('looks like PayPal');
});

test('proceeding on a listed page allows only that page, not its siblings', async ({ page }) => {
  await expectBlocked(page, site('www.shopee.ph', 'forms/fake.html'));
  await page.locator('#risk summary').click();
  await page.locator('#ack').check();
  await page.locator('#proceed').click();
  await page.waitForURL(/^http:.*forms\/fake\.html/);
  await expect(page.locator('h1')).toHaveText('Verify your account');

  await expectBlocked(page, site('www.shopee.ph', 'forms/fake2.html'));
});

test('a page cannot hide the sensitive field from the check', async ({ page }) => {
  await page.goto(site('members.test', 'hostile.html'));
  await page.waitForTimeout(500); // the decoy's check finishes (allowed: its form stays on the site)
  await expect(page).toHaveURL(/hostile\.html/);
  await page.locator('#host').locator('#card').click();
  await waitForBlockPage(page);
  await expect(page.locator('#reasons')).toContainText('collector.evil.test');
});

test('the popup check reports warning signs without claiming a site is safe', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/ui/popup.html`);
  const status = (url) => page.evaluate((u) => chrome.runtime.sendMessage({ type: 'status', url: u }), url);
  const suspicious = await status(site('absher-gov.com', 'login.html'));
  assert.equal(suspicious.state, 'warning');
  assert.deepEqual(suspicious.evidence.map((e) => e.code).sort(), ['brand-with-words', 'fake-gov']);
  assert.equal((await status(site('www.shopee.ph', 'other.html'))).state, 'ok');
  assert.equal((await status(site('www.shopee.ph', 'forms/fake.html'))).state, 'warning');
  assert.equal((await status('chrome://settings/')).state, 'unsupported');
  await expect(page.locator('#state')).toHaveText("This page can't be checked"); // the popup's own tab
});

// A page must not be able to talk its way out of the warning. blockShown: in this tab, or in the new
// one that replaces a page that keeps fighting.
const blockShown = (context) => expect.poll(() => context.pages().some((p) => p.url().includes('/ui/block.html')), { timeout: 8000 }).toBe(true);
const evilGone = (context) => expect.poll(() => context.pages().some((p) => p.url().includes('/attack/')), { timeout: 8000 }).toBe(false);

for (const [attack, host] of [['jump-204', 'listed-phish.test'], ['jump-hang', 'listed-phish.test'], ['jump-loop', 'listed-phish.test'],
  ['jump-204', 'www.roblox.com.et'], ['change-address', 'bighost.test']]) {
  for (const via of ['direct', 'redirect']) {
    test(`${attack} on ${host} (${via}) cannot cancel the block`, async ({ context, page }) => {
      const target = site(host, `attack/${attack}`);
      page.goto(via === 'direct' ? target : site('short.test', 'redirect?to=' + encodeURIComponent(target))).catch(() => {});
      await blockShown(context);
      await evilGone(context);
    });
  }
}

for (const attack of ['clobber-form', 'clobber-title', 'clobber-query', 'closed-shadow', 'late-title', 'late-type']) {
  test(`${attack} cannot hide the sensitive field`, async ({ page }) => {
    await page.goto(site('somesite-xyz.test', `attack/${attack}`));
    await page.waitForTimeout(500);
    if (attack === 'closed-shadow') await page.mouse.click(60, 30);
    else await page.evaluate(() => Document.prototype.getElementById.call(document, 'p').focus()).catch(() => {}); // it may already be blocked; the trap breaks Playwright's own click
    await page.keyboard.type('hunter2').catch(() => {}); // the page may be replaced while typing
    await waitForBlockPage(page);
    await expect(page.locator('#reasons')).toContainText('PayPal');
  });
}

for (const attack of ['rewrite-page', 'decoy-button', 'many-decoys', 'outside-button']) {
  test(`${attack} cannot hide the sensitive field`, async ({ page }) => {
    await page.goto(site('somesite-xyz.test', `attack/${attack}`));
    await page.waitForTimeout(700);
    await page.locator('#p').click();
    await waitForBlockPage(page, 3000);
    await expect(page.locator('#reasons')).toContainText(attack === 'rewrite-page' ? 'PayPal' : 'collector.evil.test');
  });
}

test('a login written into a blank popup is checked as the site that opened it', async ({ context, page }) => {
  await page.goto(site('somesite-xyz.test', 'attack/written-popup'));
  const [popup] = await Promise.all([context.waitForEvent('page'), page.locator('#open').click()]);
  await popup.locator('#p').click();
  await waitForBlockPage(popup, 3000);
  await expect(popup.locator('#reasons')).toContainText('PayPal');
});

test('a "Leave site?" question cannot keep the page alive', async ({ context, page }) => {
  page.on('dialog', (d) => d.dismiss().catch(() => {})); // the user (or a trick) says "stay"
  await page.goto(site('somesite-xyz.test', 'attack/stay-dialog'));
  await page.locator('#p').click().catch(() => {});
  await page.keyboard.type('x').catch(() => {});
  await blockShown(context);
  await evilGone(context);
});

test('a small shop taking PayPal is not blocked at the card field', async ({ page }) => {
  await page.goto(site('bloom-flowers.test', 'attack/shop-checkout'));
  await page.locator('#p').click();
  await page.keyboard.type('4111');
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/shop-checkout/);
});

test('instant pages are blocked every time, not just usually', async ({ context }) => {
  for (let i = 0; i < 25; i++) {
    const page = await context.newPage();
    await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>EVIL</h1>' }));
    await page.goto('https://listed-phish.test/').catch(() => {});
    await waitForBlockPage(page, 3000);
    await page.close();
  }
});

// Clicking a link while the browser is closed loads the page before the extension has started.
for (const restart of [false, true]) {
  const when = restart ? 'the browser starts' : 'the extension is installed';

  test(`a phishing page already open when ${when} is blocked`, async () => {
    const context = await launchWithOpenPage(site('www.roblox.com.et', 'profile.html'), restart);
    await waitForBlockPage(context.page, 5000);
    await context.close();
  });

  test(`the password field is watched on a page already open when ${when}`, async () => {
    const context = await launchWithOpenPage(site('absher-gov.com', 'login.html'), restart);
    await context.page.waitForTimeout(1500);
    await context.page.locator('#password').click();
    await waitForBlockPage(context.page, 5000);
    await context.close();
  });
}

async function launchWithOpenPage(url, restart) {
  const dir = await newUserDataDir();
  if (restart) {
    const first = await launch(dir);
    await useLists(first, 'good');
    await first.close();
  }
  const context = await launch(dir);
  context.page = await context.newPage();
  await context.page.goto(url).catch(() => {}); // fails if the block page is already replacing it
  return context;
}

test('every icon shows the whole logo', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/ui/popup.html`);
  const colours = await page.evaluate(() => Promise.all(Object.entries(chrome.runtime.getManifest().icons).map(async ([size, file]) => {
    const image = await createImageBitmap(await (await fetch(chrome.runtime.getURL(file))).blob());
    const canvas = new OffscreenCanvas(+size, +size).getContext('2d');
    canvas.drawImage(image, 0, 0);
    return [0.5, 0.93].map((y) => [...canvas.getImageData(size / 2, Math.floor(size * y), 1, 1).data].join());
  })));
  for (const [middle, bottom] of colours) {
    expect(middle).toBe('255,107,87,255'); // the odd fish
    expect(bottom).toBe('154,216,245,255'); // the lower fish
  }
});
