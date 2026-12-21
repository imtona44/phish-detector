// Real-world test: the real extension with the real, freshly built list (npm run build:lists -- --out site/lists --save site/sources first).
//   Phishing: reported links and impersonation addresses are opened at their true address, but the browser
//             is told that every host is this computer, where a harmless login page answers. No phishing
//             site is ever contacted.
//   Legit:    real sites are opened live; every password field found is clicked.
// Usage: node test/real/run.js [--phish 60] [--seed 1]    Writes test-results/real/report.json + screenshots.
import http from 'node:http';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { newUserDataDir } from '../e2e/fixtures.js';
import { SOURCES, sourceText, fetchTrancoTop } from '../../build/sources.js';
import { parseDomainList, parseUrlList } from '../../build/lists-lib.js';
import { registrableDomain } from '../../extension/engine/domain.js';
import { LEGIT } from './legit.js';

const { values: args } = parseArgs({ options: { phish: { type: 'string', default: '60' }, seed: { type: 'string', default: '1' } } });
const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('test-results/real/', ROOT);
const EXTENSION = fileURLToPath(new URL('extension', ROOT));
await mkdir(OUT, { recursive: true });

let seed = Number(args.seed);
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const sample = (list, n) => Array.from({ length: Math.min(n, list.length) }, () => list.splice(Math.floor(random() * list.length), 1)[0]);

// Impersonation addresses that rules must catch without any list. stage: when the block must come.
const IMPERSONATION = [
  ['https://www.roblox.com.et/users/1/profile', 'open'], ['https://paypa1.com/', 'open'], ['https://rnicrosoft.com/login', 'open'],
  ['https://gooogle.com/', 'open'], ['https://paypal.com.secure-login.xyz/', 'open'], ['https://paypal-login.weebly.com/', 'open'],
  ['https://gca5h.com/', 'open'], ['https://steamcommunlty.com/', 'open'], ['https://netflix.top/', 'open'],
  ['https://gcash-verify.com/', 'field'], ['https://absher-gov.com/', 'field'], ['https://alrajhibank-sa.com/', 'field'],
  ['https://paypal-login.com/', 'field'], ['https://xn--pypal-4ve.com/', 'field'], ['http://203.0.113.7/login', 'field'],
];

const n = Number(args.phish);
const top = new Set((await fetchTrancoTop(1_000_000)));
const cases = IMPERSONATION.map(([url, stage]) => ({ group: 'Impersonation (rules)', url, stage }));
for (const source of SOURCES) {
  const text = await sourceText(source);
  const entries = source.kind === 'domains'
    ? // Not a hosting platform's own address (fra1.digitaloceanspaces.com): the build drops those on purpose.
    parseDomainList(text).filter((d) => registrableDomain(d) && !top.has(registrableDomain(d))).map((d) => `https://${d}/`)
    : parseUrlList(text).filter((u) => u.includes('/')).map((u) => `https://${u}`);
  for (const url of sample(entries, Math.round(n / SOURCES.length))) cases.push({ group: source.name, url, stage: 'open' });
}

// The lists, exactly as published.
const lists = http.createServer(async (req, res) => {
  try { res.end(await readFile(new URL(`site${new URL(req.url, 'http://x').pathname}`, ROOT))); } catch { res.writeHead(404).end(); }
}).listen(8766);

// A browser with the extension and the real list. status() asks the question the popup asks.
async function start(extraArgs = []) {
  const context = await chromium.launchPersistentContext(await newUserDataDir(), {
    channel: 'chromium', ignoreHTTPSErrors: true, viewport: { width: 1100, height: 760 },
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, ...extraArgs],
  });
  const sw = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  await sw.evaluate(async () => {
    await chrome.storage.local.set({ listBaseUrl: 'http://127.0.0.1:8766/lists/' });
    await globalThis.updateListsNow();
  });
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/ui/popup.html`);
  return { context, status: (url) => popup.evaluate((u) => chrome.runtime.sendMessage({ type: 'status', url: u }), url) };
}

// The stand-in for every phishing site, over http and https (with a throwaway certificate).
const FAKE = '<!doctype html><title>Sign in</title><h1>Sign in</h1><form><input name="user"><input id="p" type="password"></form>';
const answer = (req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(FAKE);
const pem = execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', '-', '-days', '2', '-subj', '/CN=phish-detector-test'],
  { env: { ...process.env, MSYS_NO_PATHCONV: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const fakes = [http.createServer(answer).listen(8780), https.createServer({ key: pem, cert: pem }, answer).listen(8743)];

let { context, status } = await start(['--host-resolver-rules=MAP *:80 127.0.0.1:8780, MAP *:443 127.0.0.1:8743, EXCLUDE 127.0.0.1']);
const list = (await status('https://example.com/')).list;
if (!list || list.count < 100_000) throw new Error('The real list did not load');
console.log(`List loaded: ${list.count.toLocaleString('en')} entries, updated ${list.updated}`);

const onBlockPage = (page) => page.url().includes('/ui/block.html');
// Polls the address. (page.waitForURL gives up as soon as the phishing page is cancelled, which is
// just before the block page appears, and would report a block as a miss.)
const waitBlock = async (page, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (onBlockPage(page)) return true;
  return onBlockPage(page);
};
const slug = (url) => url.replace(/^https?:\/\//, '').replace(/[^a-z0-9.]+/gi, '_').slice(0, 60);

for (const c of cases) {
  const page = await context.newPage();
  const start = Date.now();
  page.goto(c.url, { waitUntil: 'commit' }).catch(() => {});
  c.result = (await waitBlock(page, 2500)) ? 'open' : 'none';
  if (c.result === 'none') {
    await page.locator('#p').click({ timeout: 3000 }).catch(() => {});
    if (await waitBlock(page, 2500)) c.result = 'field';
  } else c.ms = Date.now() - start;
  c.popup = (await status(c.url)).state;
  c.reason = onBlockPage(page) ? (await page.locator('#reasons').innerText()).split('\n')[0] : '';
  c.pass = c.result === c.stage || (c.stage === 'field' && c.result === 'open');
  if (c.group.startsWith('Impersonation')) await page.screenshot({ path: fileURLToPath(new URL(`phish-${slug(c.url)}.png`, OUT)) });
  console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.result.padEnd(5)}  ${c.url.slice(0, 90)}  ${c.reason}`);
  await page.close();
}

await context.close();
for (const s of fakes) s.close();
({ context, status } = await start()); // the real internet

const legit = [];
for (const url of LEGIT) {
  const page = await context.newPage();
  const r = { url, fields: 0 };
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch((e) => { r.error = String(e).split('\n')[0].slice(0, 120); });
  await page.waitForTimeout(2500);
  r.final = page.url();
  r.blocked = onBlockPage(page);
  const fields = page.locator('input[type=password]:visible');
  for (let i = 0; !r.blocked && i < Math.min(await fields.count().catch(() => 0), 3); i++) {
    await fields.nth(i).focus({ timeout: 3000 }).then(() => { r.fields++; }, () => {});
    r.blocked = await waitBlock(page, 1200);
  }
  r.popup = (await status(url)).state;
  r.popupFinal = /^https?:/.test(r.final) ? (await status(r.final)).state : r.popup;
  r.loaded = !r.error && /^https?:/.test(r.final);
  if (r.popup === 'warning' || r.popupFinal === 'warning') r.evidence = (await status(r.popup === 'warning' ? url : r.final)).evidence;
  r.pass = !r.blocked && r.popup === 'ok' && r.popupFinal === 'ok';
  if (r.blocked) await page.screenshot({ path: fileURLToPath(new URL(`legit-${slug(url)}.png`, OUT)) });
  console.log(`${!r.pass ? 'FAIL' : r.loaded ? 'PASS' : 'PASS (address only, site did not load)'}  ${r.blocked ? 'BLOCKED' : 'clear'}  popup=${r.popup}  fields=${r.fields}  ${url}${r.evidence ? ` ${JSON.stringify(r.evidence)}` : ''}${r.error ? `  (${r.error})` : ''}`);
  legit.push(r);
  await page.close();
}
await context.close();
lists.close();

const groups = {};
for (const c of cases) { const g = groups[c.group] ??= { total: 0, pass: 0 }; g.total++; g.pass += c.pass; }
const times = cases.filter((c) => c.ms).map((c) => c.ms).sort((a, b) => a - b);
const summary = { list, phishing: groups, msToBlock: { median: times[times.length >> 1], slowest: times.at(-1) }, legit: { total: legit.length, pass: legit.filter((r) => r.pass).length, loaded: legit.filter((r) => r.loaded).length, passwordFieldsClicked: legit.reduce((s, r) => s + r.fields, 0) } };
await writeFile(new URL('report.json', OUT), JSON.stringify({ summary, cases, legit }, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (cases.some((c) => !c.pass) || legit.some((r) => !r.pass)) process.exitCode = 1;
