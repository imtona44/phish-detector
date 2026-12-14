# Phish Detector v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace v1's additive score with a block-or-nothing extension that blocks on hard evidence when a page opens, blocks on risk evidence when a sensitive field is focused, and checks local copies of public phishing lists.

**Architecture:** Pure, Node-tested logic lives in `extension/engine/` (domain parsing, brands, evidence, verdict, fingerprints). The MV3 service worker (`extension/background/`) loads it as ES modules, holds the lists, and redirects tabs to `extension/ui/block.html`. A GitHub Actions job (`build/`) builds compact fingerprint lists from Phishing.Database and Phishing Army every 3 hours and publishes them on GitHub Pages.

**Tech Stack:** Chrome Manifest V3 (Chromium browsers: Chrome, Brave, Edge), plain JavaScript ES modules, Node 22 (`node:test`), Playwright (dev only) for browser tests, GitHub Actions + GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-13-phish-detector-v2-design.md`

## Global Constraints

- Two outcomes only: **block** or **nothing**. No score is ever shown to the user.
- Hard evidence blocks at moment 1 (page opens); risk evidence blocks only at moment 2 (sensitive field focused) and only on sites outside the Tranco top 100k.
- A registrable domain in the Tranco top 100k is never blocked by brand rules; only a known-phishing list match can block it.
- Proceeding past a block is remembered **until the browser closes** (`chrome.storage.session`).
- Every user-facing string lives in `extension/_locales/en/messages.json`.
- No adult brands in the brand lists. Adult domains stay in the popular list.
- Lists: Phishing.Database and Phishing Army only. OpenPhish and PhishTank are not used. All lookups happen on the device.
- No runtime dependencies. The only package is the dev dependency `@playwright/test`.
- Code license: MIT.
- Node 22 or newer.
- **Commit steps run only if the user has approved committing.** The user's standing rule is to never commit or push unless asked; if they haven't, skip every "Commit" step and leave the changes in the working tree.

## Deviations from the spec, decided while planning

- **Folder layout:** `engine/` lives inside `extension/` (`extension/engine/`). A browser extension can't load files outside its own folder, so the spec's sibling `engine/` folder isn't possible.
- **URL normalization drops the scheme** (`http`/`https`): phishing links are often listed as `http://` but served over `https://`, so matching without the scheme is more reliable.
- **Download size:** the active lists pack to about 10 MB (393k + 150k domains, 789k links). Following the spec's fallback, the build publishes a **weekly base** plus a small **cumulative change file** against that base on every 3-hour run. Users download the base once a week and only the change files otherwise.
- **Public Suffix List** is bundled in the extension (`extension/engine/psl-data.js`) and refreshed weekly by its own workflow; the list build uses that same copy.
- **Moment 2 page signals:** the page title plus the first five `h1`/`h2` headings stand in for the spec's "title or visible heading".
- **Changes during execution:** Phishing Army was disabled on 2026-12-14 (`enabled: false` in `build/sources.js`, removed from the credit text) because several of its upstream sources forbid redistribution; see `NOTICE`.

## File structure

```
phish-detector/
├── package.json                      scripts; type: module; devDependency @playwright/test
├── playwright.config.js
├── extension/                        ← "Load unpacked" points here
│   ├── manifest.json
│   ├── config.js                     list URL + repo URL
│   ├── engine/                       pure logic, no browser APIs
│   │   ├── psl-data.js               generated Public Suffix List rules
│   │   ├── domain.js                 registrable domain, host levels, shared hosting
│   │   ├── brands/{global,sa,ph}.js  brand data (moved from brands/)
│   │   ├── brands/index.js           BRANDS, officialBrand, brandWords
│   │   ├── brands/README.md
│   │   ├── evidence.js               URL + page evidence
│   │   ├── verdict.js                block/allow decision
│   │   └── fingerprint.js            normalization, 8-byte fingerprints, sorted sets, deltas
│   ├── background/
│   │   ├── service-worker.js         wiring: navigation, messages, alarms, badge
│   │   ├── evaluate.js               evidence + list lookups → verdict
│   │   ├── lists.js                  list storage, updates, lookups
│   │   ├── idb.js                    tiny IndexedDB key-value wrapper
│   │   └── allowlist.js              "proceed" memory in storage.session
│   ├── content/
│   │   ├── sensitive.js              isSensitiveField (classic script, also Node-tested)
│   │   └── content.js                sends page facts on sensitive-field focus
│   ├── ui/
│   │   ├── block.html/.js/.css       blocking page
│   │   ├── popup.html/.js/.css       toolbar popup
│   │   └── messages.js               i18n helpers
│   ├── data/popular.bin              bundled top-100k fingerprints (first-run safeguard)
│   └── _locales/en/messages.json
├── build/
│   ├── update-psl.js                 regenerates engine/psl-data.js
│   ├── update-popular.js             regenerates extension/data/popular.bin
│   ├── sources.js                    source URLs + fetch helpers
│   ├── lists-lib.js                  parse, filter, gates, pack, base/delta
│   ├── build-lists.js                CLI run by the lists workflow
│   ├── check-brands.js               brand domains vs Tranco (ported from scripts/)
│   └── measure.js                    release gate measurements
├── test/
│   ├── *.test.js                     Node unit tests
│   └── e2e/{fixtures.js,server.js,scenarios.spec.js,pages/}
├── .github/workflows/{ci.yml,lists.yml,psl.yml}
├── .github/ISSUE_TEMPLATE/false-block.yml
├── LICENSE  NOTICE  CONTRIBUTING.md  SECURITY.md  README.md
└── docs/superpowers/{specs,plans}/
```

v1 files removed in Task 9: `manifest.json`, `checks.js`, `content.js`, `service-worker.js`, `popup.html`, `popup.js` (root), `test/checks.test.js`, `scripts/`, `test-pages/`, and the old `brands/` folder (moved in Task 2).

---

### Task 1: Project setup and Public Suffix List parsing

**Files:**
- Create: `package.json`, `build/update-psl.js`, `extension/engine/psl-data.js` (generated), `extension/engine/domain.js`
- Test: `test/domain.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces (`extension/engine/domain.js`):
  - `normalizeHost(host: string): string`: lowercase, trailing dot removed
  - `isIp(host: string): boolean`
  - `publicSuffix(host: string): string`
  - `registrableDomain(host: string): string | null`: `null` when the host is itself a public suffix; IPs return themselves
  - `isSharedHosting(suffix: string): boolean`: true for suffixes from the PSL private section (`github.io`, `pages.dev`)
  - `hostLevels(host: string): string[]`: from the full host down to the registrable domain

- [ ] **Step 1: Create `package.json` and initialise git**

```json
{
  "name": "phish-detector",
  "version": "2.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test \"test/*.test.js\"",
    "test:e2e": "playwright test",
    "update:psl": "node build/update-psl.js",
    "update:popular": "node build/update-popular.js",
    "build:lists": "node build/build-lists.js",
    "check:brands": "node build/check-brands.js",
    "measure": "node build/measure.js"
  },
  "engines": { "node": ">=22" }
}
```

Run (in `phish-detector/`):
```
git init
npm install -D @playwright/test
```
Expected: `package.json` gains a `devDependencies` entry; `package-lock.json` and `node_modules/` appear. Create `.gitignore`:

```
node_modules/
test-results/
playwright-report/
site/
```

- [ ] **Step 2: Write `build/update-psl.js`**

```js
// Downloads the Public Suffix List and writes extension/engine/psl-data.js.
// Run before each release (the psl workflow also runs it weekly): npm run update:psl
import { writeFile } from 'node:fs/promises';
import { domainToASCII, pathToFileURL } from 'node:url';

const PSL_URL = 'https://publicsuffix.org/list/public_suffix_list.dat';

// Hostnames arrive in punycode (xn--...), so Unicode rules are converted to ASCII.
function toAscii(rule) {
  const prefix = rule.startsWith('!') ? '!' : rule.startsWith('*.') ? '*.' : '';
  const rest = rule.slice(prefix.length);
  return prefix + (domainToASCII(rest) || rest);
}

export function parsePsl(text) {
  const icann = [];
  const priv = [];
  let section = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.includes('===BEGIN ICANN DOMAINS===')) section = icann;
    else if (line.includes('===BEGIN PRIVATE DOMAINS===')) section = priv;
    else if (line.includes('===END')) section = null;
    else if (section && line && !line.startsWith('//')) section.push(toAscii(line.split(/\s/)[0].toLowerCase()));
  }
  return { icann, private: priv };
}

async function main() {
  const res = await fetch(PSL_URL);
  if (!res.ok) throw new Error(`PSL download failed: HTTP ${res.status}`);
  const { icann, private: priv } = parsePsl(await res.text());
  if (icann.length < 5000 || priv.length < 1000) {
    throw new Error(`PSL looks truncated: ${icann.length} ICANN, ${priv.length} private rules`);
  }
  const body = `// Generated by build/update-psl.js from ${PSL_URL} on ${new Date().toISOString().slice(0, 10)}.
// Public Suffix List, Mozilla Public License 2.0. Do not edit by hand.
export const ICANN = ${JSON.stringify(icann)};
export const PRIVATE = ${JSON.stringify(priv)};
`;
  await writeFile(new URL('../extension/engine/psl-data.js', import.meta.url), body);
  console.log(`Wrote ${icann.length} ICANN and ${priv.length} private rules.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
```

- [ ] **Step 3: Generate the suffix data**

Run: `npm run update:psl`
Expected: `Wrote 7xxx ICANN and 3xxx private rules.` (exact counts vary) and `extension/engine/psl-data.js` exists.

- [ ] **Step 4: Write the failing test `test/domain.test.js`**

```js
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
```

- [ ] **Step 5: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL, `Cannot find module '.../extension/engine/domain.js'`.

- [ ] **Step 6: Write `extension/engine/domain.js`**

```js
// Registrable-domain parsing with the Public Suffix List (https://publicsuffix.org).
// "Registrable domain" = public suffix + one label: www.roblox.com.et → roblox.com.et.
import { ICANN, PRIVATE } from './psl-data.js';

const exact = new Set();
const wildcard = new Set(); // "*.ck" stored as "ck"
const exception = new Set(); // "!www.ck" stored as "www.ck"
const shared = new Set(); // private-section suffixes: anyone can register a name under them

for (const [rules, isPrivate] of [[ICANN, false], [PRIVATE, true]]) {
  for (const rule of rules) {
    if (rule.startsWith('!')) exception.add(rule.slice(1));
    else if (rule.startsWith('*.')) wildcard.add(rule.slice(2));
    else exact.add(rule);
    if (isPrivate && !rule.startsWith('!')) shared.add(rule.replace(/^\*\./, ''));
  }
}

export const normalizeHost = (host) => host.toLowerCase().replace(/\.$/, '');

export const isIp = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');

// Longest matching rule wins; exceptions beat wildcards; unknown endings use the default rule "*".
export function publicSuffix(host) {
  const labels = normalizeHost(host).split('.');
  for (let i = 0; i < labels.length; i++) {
    const candidate = labels.slice(i).join('.');
    if (exception.has(candidate)) return labels.slice(i + 1).join('.');
    if (exact.has(candidate)) return candidate;
    if (i + 1 < labels.length && wildcard.has(labels.slice(i + 1).join('.'))) return candidate;
  }
  return labels.at(-1);
}

export function registrableDomain(host) {
  host = normalizeHost(host);
  if (isIp(host)) return host;
  const suffix = publicSuffix(host);
  if (host === suffix) return null;
  const rest = host.slice(0, -(suffix.length + 1)).split('.');
  return `${rest.at(-1)}.${suffix}`;
}

export function isSharedHosting(suffix) {
  return shared.has(suffix) || shared.has(suffix.split('.').slice(1).join('.'));
}

export function hostLevels(host) {
  host = normalizeHost(host);
  const reg = registrableDomain(host);
  if (!reg || reg === host) return [host];
  const labels = host.split('.');
  const count = labels.length - reg.split('.').length + 1;
  return Array.from({ length: count }, (_, i) => labels.slice(i).join('.'));
}
```

- [ ] **Step 7: Run tests and confirm they pass**

Run: `npm test`
Expected: `domain.test.js` tests pass. (The v1 `test/checks.test.js` is CommonJS and now fails under `"type": "module"`; it's deleted in Task 9. To run only the new file meanwhile: `node --test test/domain.test.js`.)

- [ ] **Step 8: Commit** (only if the user approved committing)

```
git add package.json package-lock.json .gitignore build/update-psl.js extension/engine/psl-data.js extension/engine/domain.js test/domain.test.js
git commit -m "feat: Public Suffix List domain parsing"
```

---

### Task 2: Brand lists as ES modules

**Files:**
- Move: `brands/global.js`, `brands/sa.js`, `brands/ph.js`, `brands/README.md` → `extension/engine/brands/`
- Create: `extension/engine/brands/index.js`, `build/check-brands.js`
- Delete: `brands/all.js`, `scripts/check-brands.js`
- Test: `test/brands.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces (`extension/engine/brands/index.js`):
  - `BRANDS: Record<string, { name: string, aliases?: string[], domains: string[], countrySites?: true }>`
  - `officialBrand(host: string): string | null`: brand key whose official domain is `host` or a parent of it
  - `brandWords(key: string, brand): string[]`: the key plus official-domain first labels of 8+ letters
  - `allOfficialDomains(): string[]`

- [ ] **Step 1: Move the files and convert them to ES modules**

```
mkdir -p extension/engine/brands
git mv brands/global.js brands/sa.js brands/ph.js brands/README.md extension/engine/brands/ 2>/dev/null || mv brands/global.js brands/sa.js brands/ph.js brands/README.md extension/engine/brands/
rm -f brands/all.js scripts/check-brands.js
rmdir brands
cd extension/engine/brands
sed -i 's/^Object.assign(globalThis.BRANDS ??= {}, {$/export default {/; s/^});$/};/' global.js sa.js ph.js
cd ../../..
```

Check: `head -4 extension/engine/brands/sa.js` shows `export default {`, and `tail -1 extension/engine/brands/sa.js` shows `};`.

- [ ] **Step 2: Write the failing test `test/brands.test.js`**

```js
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
```

- [ ] **Step 3: Run it and confirm it fails**

Run: `node --test test/brands.test.js`
Expected: FAIL, `Cannot find module '.../brands/index.js'`.

- [ ] **Step 4: Write `extension/engine/brands/index.js`**

```js
// All brand lists merged. To add a region, import its file here (see README.md in this folder).
import global from './global.js';
import sa from './sa.js';
import ph from './ph.js';

export const BRANDS = Object.freeze({ ...global, ...sa, ...ph });

export function officialBrand(host) {
  host = host.toLowerCase();
  for (const [key, brand] of Object.entries(BRANDS)) {
    if (brand.domains.some((d) => host === d || host.endsWith(`.${d}`))) return key;
  }
  return null;
}

// Words that identify a brand inside a domain: its key, plus distinctive official labels
// (alrajhibank, steamcommunity). Labels under 8 letters ("live", "office") are ordinary words.
export function brandWords(key, brand) {
  const labels = brand.domains.map((d) => d.split('.')[0]).filter((l) => l.length >= 8);
  return [...new Set([key, ...labels])];
}

export const allOfficialDomains = () => Object.values(BRANDS).flatMap((b) => b.domains);
```

- [ ] **Step 5: Update the "Adding a country" section of `extension/engine/brands/README.md`**

Replace that section with:

```markdown
## Adding a country

1. Create `xx.js` here, copying the shape of `ph.js` (`export default { ... };`)
2. Import it in `index.js` and add it to the `BRANDS` spread
3. Run `npm run check:brands` to confirm every domain is real
4. Run `npm test`
```

- [ ] **Step 6: Write `build/check-brands.js`**

```js
// Checks every official brand domain against the Tranco top-1M list; domains not in it get a
// DNS lookup. A domain that doesn't resolve is probably a typo. Usage: npm run check:brands
import { promises as dns } from 'node:dns';
import { BRANDS } from '../extension/engine/brands/index.js';
import { fetchTrancoTop } from './sources.js';

async function resolves(domain) {
  for (const lookup of [dns.resolve4, dns.resolve6]) {
    try {
      if ((await lookup.call(dns, domain)).length) return true;
    } catch {}
  }
  return false;
}

const top = await fetchTrancoTop(1_000_000);
const ranks = new Map(top.map((d, i) => [d, i + 1]));
const unranked = [];
const dead = [];
for (const [key, brand] of Object.entries(BRANDS)) {
  for (const domain of brand.domains) {
    const rank = ranks.get(domain);
    if (!rank) ((await resolves(domain)) ? unranked : dead).push(`${domain} (${key})`);
    console.log(`${rank ? String(rank).padStart(7) : '      -'}  ${domain}`);
  }
}
if (unranked.length) console.log(`\nNot in the top 1M but the domain exists, check it's really the brand's:\n  ${unranked.join('\n  ')}`);
if (dead.length) console.log(`\nDomain doesn't resolve, probably a typo:\n  ${dead.join('\n  ')}`);
if (!unranked.length && !dead.length) console.log('\nAll official domains are in the top 1M.');
if (dead.length) process.exitCode = 1;
```

(`build/sources.js`, which provides `fetchTrancoTop`, is created in Task 7. Running this script waits until then.)

- [ ] **Step 7: Run tests and confirm they pass**

Run: `node --test test/domain.test.js test/brands.test.js`
Expected: all pass.

- [ ] **Step 8: Commit** (only if the user approved committing)

```
git add extension/engine/brands build/check-brands.js test/brands.test.js
git commit -m "refactor: brand lists as ES modules with helpers"
```

---

### Task 3: URL evidence

**Files:**
- Create: `extension/engine/evidence.js`
- Test: `test/evidence-url.test.js`

**Interfaces:**
- Consumes: `registrableDomain`, `publicSuffix`, `isIp`, `isSharedHosting` (Task 1); `BRANDS`, `officialBrand`, `brandWords` (Task 2).
- Produces (`extension/engine/evidence.js`):
  - Evidence object: `{ code: string, kind: 'hard' | 'risk', params: { domain?, brand?, official?, word?, target?, host? } }`
  - Codes produced here: `lookalike` (hard), `brand-unofficial-domain` (hard, or risk for `countrySites` / keys under 5 letters), `brand-in-subdomain` (hard), `brand-with-words` (risk), `fake-gov` (risk), `ip-host` (risk), `punycode` (risk)
  - `urlEvidence(href: string, { popular: boolean }): Evidence[]`
  - `TYPO_MIN_LENGTH = 6`, `normalizeHomoglyphs(label)`, `editDistance(a, b)`

- [ ] **Step 1: Write the failing test `test/evidence-url.test.js`**

```js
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
  only('https://amazon.nl/', 'brand-unofficial-domain', 'risk'); // Amazon has country sites
  only('https://bdo.com/', 'brand-unofficial-domain', 'risk'); // short key other companies share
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
  only('https://xn--pypal-4ve.com/', 'punycode', 'risk');
});

test('popular sites skip brand rules', () => {
  assert.deepEqual(ev('https://paypa1.com/', true), []);
  assert.deepEqual(ev('https://www.roblox.com.et/', true), []);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test test/evidence-url.test.js`
Expected: FAIL, `Cannot find module '.../evidence.js'`.

- [ ] **Step 3: Write `extension/engine/evidence.js`**

```js
// Evidence: individual findings about a URL or page, each "hard" (block on open) or
// "risk" (block only when a sensitive field is used). Never summed into a score.
import { registrableDomain, publicSuffix, isIp, isSharedHosting } from './domain.js';
import { BRANDS, officialBrand, brandWords } from './brands/index.js';

// One-letter typos are only checked for words this long; shorter ones hit real words (gcash vs cash).
export const TYPO_MIN_LENGTH = 6;

// Characters attackers swap in. Order matters: 'rn' before single characters.
const HOMOGLYPHS = [['rn', 'm'], ['vv', 'w'], ['0', 'o'], ['1', 'l'], ['3', 'e'], ['5', 's']];

export function normalizeHomoglyphs(label) {
  return HOMOGLYPHS.reduce((s, [from, to]) => s.split(from).join(to), label.toLowerCase());
}

export function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

const isTypo = (name, word) =>
  word.length >= TYPO_MIN_LENGTH && Math.abs(name.length - word.length) <= 1 && editDistance(name, word) === 1;

export function urlEvidence(href, { popular }) {
  const host = new URL(href).hostname.toLowerCase();
  const evidence = [];
  const add = (code, kind, params) => evidence.push({ code, kind, params });

  if (isIp(host)) {
    add('ip-host', 'risk', { host });
    return evidence;
  }
  if (host.split('.').some((label) => label.startsWith('xn--'))) add('punycode', 'risk', { host });

  const reg = registrableDomain(host);
  if (!reg) return evidence;
  const suffix = publicSuffix(host);
  const shared = isSharedHosting(suffix);
  const label = reg.slice(0, -(suffix.length + 1));
  const subLabels = host === reg ? [] : host.slice(0, -(reg.length + 1)).split('.');

  // On shared hosting (github.io) the user-chosen label is treated like a subdomain.
  const name = shared ? '' : label;
  const nameWords = name ? name.split('-') : [];
  const subdomainWords = [...subLabels, ...(shared ? [label] : [])].flatMap((l) => l.split('-'));

  // Real government sites sit under a government suffix (gov.ph), which is never part of these words.
  if ([...nameWords, ...subdomainWords].includes('gov')) add('fake-gov', 'risk', { domain: reg });

  if (popular || officialBrand(host)) return evidence;

  for (const [key, brand] of Object.entries(BRANDS)) {
    const found = brandEvidence(key, brand, { reg, name, nameWords, subdomainWords });
    if (found) evidence.push(found);
  }
  return evidence;
}

// The strongest finding for one brand, or null.
function brandEvidence(key, brand, { reg, name, nameWords, subdomainWords }) {
  const words = brandWords(key, brand);
  const params = { domain: reg, brand: brand.name, official: brand.domains[0] };

  if (name && words.includes(name)) {
    // Brands with country sites (amazon.nl) and short shared names (bdo.com) only count as risk.
    const kind = brand.countrySites || key.length < 5 ? 'risk' : 'hard';
    return { code: 'brand-unofficial-domain', kind, params };
  }
  if (name) {
    const word = words.find((w) => normalizeHomoglyphs(name) === w || isTypo(name, w));
    if (word) return { code: 'lookalike', kind: 'hard', params: { ...params, word } };
  }
  if (nameWords.some((w) => words.includes(w))) return { code: 'brand-with-words', kind: 'risk', params };
  if (subdomainWords.some((w) => words.includes(w))) return { code: 'brand-in-subdomain', kind: 'hard', params };
  return null;
}
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `node --test test/evidence-url.test.js`
Expected: all pass.

- [ ] **Step 5: Commit** (only if the user approved committing)

```
git add extension/engine/evidence.js test/evidence-url.test.js
git commit -m "feat: URL evidence with hard and risk kinds"
```

---

### Task 4: Page evidence and sensitive-field detection

**Files:**
- Modify: `extension/engine/evidence.js` (append)
- Create: `extension/content/sensitive.js`
- Test: `test/evidence-page.test.js`, `test/sensitive.test.js`

**Interfaces:**
- Consumes: `registrableDomain` (Task 1); `BRANDS`, `officialBrand` (Task 2).
- Produces:
  - Page facts object (sent by the content script): `{ title: string, headings: string[], formAction: string | null }`
  - `pageEvidence(facts, href: string): Evidence[]`: codes `brand-in-page` (risk), `form-elsewhere` (risk)
  - `containsWord(text: string, word: string): boolean`: Unicode word boundaries
  - `globalThis.isSensitiveField(el): boolean`, set by `extension/content/sensitive.js`. `el` needs `type`, `name`, `id`, `placeholder`, `getAttribute(name)`, `labels`.

- [ ] **Step 1: Write the failing test `test/evidence-page.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { pageEvidence, containsWord } from '../extension/engine/evidence.js';

const facts = (over = {}) => ({ title: '', headings: [], formAction: null, ...over });
const codes = (f, href) => pageEvidence(f, href).map((e) => e.code);

test('brand named in the title or a heading of a non-brand site', () => {
  assert.deepEqual(codes(facts({ title: 'GCash Login' }), 'https://gcash-verify.com/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ headings: ['Sign in to PayPal'] }), 'https://example.org/'), ['brand-in-page']);
  const [absher] = pageEvidence(facts({ title: 'أبشر - تسجيل الدخول' }), 'https://absher-gov.com/');
  assert.deepEqual(absher.params, { domain: 'absher-gov.com', brand: 'Absher', official: 'absher.sa' });
});

test('brand words inside other words, and the brand on its own sites, are fine', () => {
  assert.deepEqual(codes(facts({ title: 'Purchase history' }), 'https://shop.example.com/'), []);
  assert.deepEqual(codes(facts({ title: 'Google' }), 'https://www.youtube.com/'), []);
});

test('form sending data to another site', () => {
  const [e] = pageEvidence(facts({ formAction: 'https://collector.evil.example/steal' }), 'https://example.org/login');
  assert.equal(e.code, 'form-elsewhere');
  assert.equal(e.params.target, 'collector.evil.example');
  assert.deepEqual(codes(facts({ formAction: '/login' }), 'https://example.org/'), []);
  assert.deepEqual(codes(facts({ formAction: 'https://login.live.com/post' }), 'https://login.microsoftonline.com/'), []);
});

test('containsWord respects word boundaries in any script', () => {
  assert.equal(containsWord('Chase online', 'Chase'), true);
  assert.equal(containsWord('purchase', 'Chase'), false);
  assert.equal(containsWord('مرحبا أبشر', 'أبشر'), true);
});
```

- [ ] **Step 2: Write the failing test `test/sensitive.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/content/sensitive.js';

const field = ({ type = 'text', name = '', id = '', placeholder = '', autocomplete = '', aria = '', label = '' } = {}) => ({
  type, name, id, placeholder,
  getAttribute: (n) => ({ autocomplete, 'aria-label': aria })[n] ?? null,
  labels: label ? [{ textContent: label }] : [],
});

test('sensitive fields', () => {
  for (const f of [
    field({ type: 'password' }),
    field({ autocomplete: 'cc-number' }),
    field({ autocomplete: 'one-time-code' }),
    field({ name: 'cardNumber' }),
    field({ id: 'cvv' }),
    field({ placeholder: 'Enter your MPIN' }),
    field({ label: 'Verification code' }),
    field({ aria: 'PIN' }),
  ]) assert.equal(globalThis.isSensitiveField(f), true, JSON.stringify(f));
});

test('ordinary fields', () => {
  for (const f of [field({ name: 'email' }), field({ name: 'search' }), field({ id: 'shipping' }), field({ placeholder: 'Spinner speed' })]) {
    assert.equal(globalThis.isSensitiveField(f), false, JSON.stringify(f));
  }
});
```

- [ ] **Step 3: Run them and confirm they fail**

Run: `node --test test/evidence-page.test.js test/sensitive.test.js`
Expected: FAIL, `pageEvidence` is not exported, and `Cannot find module '.../content/sensitive.js'`.

- [ ] **Step 4: Append to `extension/engine/evidence.js`**

```js
// Whole-word match in any script: \b only knows English letters, so boundaries use \p{L}/\p{N}.
export function containsWord(text, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

// Page facts come from the content script when a sensitive field is focused.
export function pageEvidence(facts, href) {
  const host = new URL(href).hostname.toLowerCase();
  const reg = registrableDomain(host) ?? host;
  const pageBrand = officialBrand(host);
  const evidence = [];

  const text = [facts.title, ...facts.headings].join('\n');
  const hit = Object.entries(BRANDS).find(([key, b]) =>
    key !== pageBrand && [b.name, ...(b.aliases ?? [])].some((n) => containsWord(text, n)));
  if (hit) {
    evidence.push({ code: 'brand-in-page', kind: 'risk', params: { domain: reg, brand: hit[1].name, official: hit[1].domains[0] } });
  }

  if (facts.formAction) {
    const target = new URL(facts.formAction, href);
    const sameBrand = pageBrand && officialBrand(target.hostname) === pageBrand;
    const targetReg = registrableDomain(target.hostname) ?? target.hostname;
    if (target.protocol.startsWith('http') && targetReg !== reg && !sameBrand) {
      evidence.push({ code: 'form-elsewhere', kind: 'risk', params: { domain: reg, target: target.hostname } });
    }
  }
  return evidence;
}
```

- [ ] **Step 5: Write `extension/content/sensitive.js`**

```js
// Classic script (loaded before content.js) that defines globalThis.isSensitiveField.
// No import/export, so the same file also loads in Node tests.
(() => {
  const AUTOCOMPLETE = /\b(cc-number|cc-csc|one-time-code)\b/;
  const WORDS = new Set(['cvv', 'cvc', 'csc', 'otp', 'mpin', 'pin', 'passcode', 'cardnumber', 'ccnumber', 'cardno']);
  const PHRASES = /card.?number|security.?code|one.?time|verification.?code/;

  globalThis.isSensitiveField = function isSensitiveField(el) {
    if (el.type === 'password') return true;
    if (AUTOCOMPLETE.test((el.getAttribute('autocomplete') || '').toLowerCase())) return true;
    const label = el.labels && el.labels[0] ? el.labels[0].textContent : '';
    const text = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), label].filter(Boolean).join(' ').toLowerCase();
    return PHRASES.test(text) || text.split(/[^a-z0-9]+/).some((token) => WORDS.has(token));
  };
})();
```

- [ ] **Step 6: Run tests and confirm they pass**

Run: `node --test test/evidence-page.test.js test/sensitive.test.js test/evidence-url.test.js`
Expected: all pass.

- [ ] **Step 7: Commit** (only if the user approved committing)

```
git add extension/engine/evidence.js extension/content/sensitive.js test/evidence-page.test.js test/sensitive.test.js
git commit -m "feat: page evidence and sensitive-field detection"
```

---

### Task 5: Verdict

**Files:**
- Create: `extension/engine/verdict.js`
- Test: `test/verdict.test.js`

**Interfaces:**
- Consumes: Evidence objects (Tasks 3–4), plus a `listed` evidence `{ code: 'listed', kind: 'hard', params: { domain } }` added in Task 9.
- Produces: `decide({ evidence: Evidence[], popular: boolean, moment: 1 | 2 }): { action: 'block' | 'allow', evidence: Evidence[] }`. The returned evidence holds only the items that caused the block.

- [ ] **Step 1: Write the failing test `test/verdict.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../extension/engine/verdict.js';

const hard = { code: 'lookalike', kind: 'hard', params: {} };
const risk = { code: 'brand-with-words', kind: 'risk', params: {} };
const listed = { code: 'listed', kind: 'hard', params: {} };

test('verdict matrix', () => {
  const cases = [
    // evidence, popular, moment, expected action
    [[], false, 1, 'allow'],
    [[hard], false, 1, 'block'],
    [[hard], true, 1, 'allow'],
    [[risk], false, 1, 'allow'],
    [[risk], false, 2, 'block'],
    [[risk], true, 2, 'allow'],
    [[hard], false, 2, 'block'],
    [[listed], true, 1, 'block'],
    [[listed], true, 2, 'block'],
  ];
  for (const [evidence, popular, moment, want] of cases) {
    assert.equal(decide({ evidence, popular, moment }).action, want, JSON.stringify({ evidence, popular, moment }));
  }
});

test('a block returns only the evidence that caused it', () => {
  assert.deepEqual(decide({ evidence: [risk, hard], popular: false, moment: 1 }).evidence, [hard]);
  assert.deepEqual(decide({ evidence: [hard, listed], popular: false, moment: 1 }).evidence, [listed]);
  assert.deepEqual(decide({ evidence: [risk], popular: false, moment: 2 }).evidence, [risk]);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test test/verdict.test.js`
Expected: FAIL, `Cannot find module '.../verdict.js'`.

- [ ] **Step 3: Write `extension/engine/verdict.js`**

```js
// Block or allow. Moment 1 = page opening, moment 2 = a sensitive field was focused.
export function decide({ evidence, popular, moment }) {
  const listed = evidence.filter((e) => e.code === 'listed');
  if (listed.length) return { action: 'block', evidence: listed };
  if (popular) return { action: 'allow', evidence: [] };

  const hard = evidence.filter((e) => e.kind === 'hard');
  if (hard.length) return { action: 'block', evidence: hard };

  if (moment === 2) {
    const risk = evidence.filter((e) => e.kind === 'risk');
    if (risk.length) return { action: 'block', evidence: risk };
  }
  return { action: 'allow', evidence: [] };
}
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `node --test test/verdict.test.js`
Expected: all pass.

- [ ] **Step 5: Commit** (only if the user approved committing)

```
git add extension/engine/verdict.js test/verdict.test.js
git commit -m "feat: block-or-allow verdict"
```

---

### Task 6: Fingerprints, sets and deltas

**Files:**
- Create: `extension/engine/fingerprint.js`
- Test: `test/fingerprint.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces (`extension/engine/fingerprint.js`):
  - `normalizeDomain(d: string): string`: lowercase, no trailing dot, no leading `www.`
  - `normalizeUrl(href: string): string`: `host[:port]path?query`, no scheme, no `www.`, no fragment, no trailing slash. Adds `http://` when the scheme is missing.
  - `fingerprint(text: string): Promise<bigint>`: first 8 bytes of SHA-256, big-endian
  - `fingerprintAll(texts: string[]): Promise<BigUint64Array>`: sorted, unique
  - `sortedUnique(values: BigUint64Array | bigint[]): BigUint64Array`
  - `class FingerprintSet { constructor(sorted?: BigUint64Array); size: number; has(fp: bigint): boolean; values: BigUint64Array }`
  - `diff(base, current): { added: BigUint64Array, removed: BigUint64Array }`
  - `applyDelta(base, added, removed): BigUint64Array`
  - `toBuffer(values: BigUint64Array): ArrayBuffer`, `fromBuffer(bytes: ArrayBuffer | Uint8Array): BigUint64Array` (copies, so alignment never matters)
  - `sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string>`

- [ ] **Step 1: Write the failing test `test/fingerprint.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDomain, normalizeUrl, fingerprint, fingerprintAll, sortedUnique, FingerprintSet,
  diff, applyDelta, toBuffer, fromBuffer, sha256Hex,
} from '../extension/engine/fingerprint.js';

test('normalization', () => {
  assert.equal(normalizeDomain('WWW.Evil.COM.'), 'evil.com');
  assert.equal(normalizeUrl('HTTP://Www.Evil.com/Login/#top'), 'evil.com/Login');
  assert.equal(normalizeUrl('https://evil.com/'), 'evil.com');
  assert.equal(normalizeUrl('https://evil.com:8443/a?x=1'), 'evil.com:8443/a?x=1');
  assert.equal(normalizeUrl('evil.com/path'), 'evil.com/path');
  assert.equal(normalizeUrl('http://evil.com/login'), normalizeUrl('https://www.evil.com/login/'));
});

test('fingerprints are stable 64-bit values', async () => {
  const a = await fingerprint('evil.com');
  assert.equal(typeof a, 'bigint');
  assert.equal(a, await fingerprint('evil.com'));
  assert.notEqual(a, await fingerprint('evil.co'));
});

test('sets: sorted, unique, searchable', async () => {
  const values = await fingerprintAll(['b.com', 'a.com', 'b.com']);
  assert.equal(values.length, 2);
  assert.ok(values[0] < values[1]);
  const set = new FingerprintSet(values);
  assert.equal(set.has(await fingerprint('a.com')), true);
  assert.equal(set.has(await fingerprint('c.com')), false);
  assert.equal(new FingerprintSet().has(1n), false);
  assert.deepEqual([...sortedUnique([3n, 1n, 3n, 2n])], [1n, 2n, 3n]);
});

test('diff and applyDelta round-trip', () => {
  const base = sortedUnique([1n, 2n, 3n, 4n]);
  const current = sortedUnique([2n, 3n, 5n]);
  const { added, removed } = diff(base, current);
  assert.deepEqual([...added], [5n]);
  assert.deepEqual([...removed], [1n, 4n]);
  assert.deepEqual([...applyDelta(base, added, removed)], [...current]);
});

test('buffers round-trip, including unaligned bytes', async () => {
  const values = sortedUnique([10n, 20n, 2n ** 63n]);
  const buffer = toBuffer(values);
  assert.deepEqual([...fromBuffer(buffer)], [...values]);
  const unaligned = new Uint8Array(buffer.byteLength + 1).subarray(1);
  unaligned.set(new Uint8Array(buffer));
  assert.deepEqual([...fromBuffer(unaligned)], [...values]);
  assert.match(await sha256Hex(buffer), /^[0-9a-f]{64}$/);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test test/fingerprint.test.js`
Expected: FAIL, `Cannot find module '.../fingerprint.js'`.

- [ ] **Step 3: Write `extension/engine/fingerprint.js`**

```js
// Compact list storage: every domain or URL becomes an 8-byte fingerprint (first 8 bytes of
// SHA-256). Sorted BigUint64Arrays give instant binary search; a false match is ~entries/2^64.
// Works the same in Node 22 and in the extension (both have crypto.subtle).

export const normalizeDomain = (d) => d.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');

export function normalizeUrl(href) {
  const u = new URL(href.includes('://') ? href : `http://${href}`);
  const host = normalizeDomain(u.hostname);
  const port = u.port ? `:${u.port}` : '';
  const path = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
  return `${host}${port}${path}${u.search}`;
}

const encoder = new TextEncoder();

export async function fingerprint(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return new DataView(digest).getBigUint64(0, false);
}

export async function fingerprintAll(texts) {
  const out = new BigUint64Array(texts.length);
  const CHUNK = 10000;
  for (let i = 0; i < texts.length; i += CHUNK) {
    const part = await Promise.all(texts.slice(i, i + CHUNK).map(fingerprint));
    out.set(part, i);
  }
  return sortedUnique(out);
}

export function sortedUnique(values) {
  const a = BigUint64Array.from(values).sort();
  let n = 0;
  for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[i - 1]) a[n++] = a[i];
  return a.slice(0, n);
}

export class FingerprintSet {
  constructor(sorted = new BigUint64Array(0)) {
    this.values = sorted;
  }

  get size() {
    return this.values.length;
  }

  has(fp) {
    let lo = 0;
    let hi = this.values.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const v = this.values[mid];
      if (v === fp) return true;
      if (v < fp) lo = mid + 1;
      else hi = mid - 1;
    }
    return false;
  }
}

export function diff(base, current) {
  const inBase = new FingerprintSet(base);
  const inCurrent = new FingerprintSet(current);
  return { added: current.filter((fp) => !inBase.has(fp)), removed: base.filter((fp) => !inCurrent.has(fp)) };
}

export function applyDelta(base, added, removed) {
  const gone = new FingerprintSet(removed);
  const kept = base.filter((fp) => !gone.has(fp));
  const out = new BigUint64Array(kept.length + added.length);
  out.set(kept);
  out.set(added, kept.length);
  return sortedUnique(out);
}

export const toBuffer = (values) => values.buffer.slice(values.byteOffset, values.byteOffset + values.byteLength);

export function fromBuffer(bytes) {
  const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const copy = new ArrayBuffer(view.byteLength);
  new Uint8Array(copy).set(view);
  return new BigUint64Array(copy);
}

export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `node --test test/fingerprint.test.js`
Expected: all pass.

- [ ] **Step 5: Commit** (only if the user approved committing)

```
git add extension/engine/fingerprint.js test/fingerprint.test.js
git commit -m "feat: fingerprint sets with deltas"
```

---

### Task 7: List build pipeline

**Files:**
- Create: `build/sources.js`, `build/lists-lib.js`, `build/build-lists.js`, `build/update-popular.js`, `extension/data/popular.bin` (generated)
- Test: `test/lists-lib.test.js`

**Interfaces:**
- Consumes: `registrableDomain`, `hostLevels` (Task 1); `allOfficialDomains` (Task 2); `normalizeDomain`, `normalizeUrl`, `fingerprint`, `fingerprintAll`, `diff`, `toBuffer`, `fromBuffer`, `sha256Hex` (Task 6).
- Produces:
  - `build/sources.js`: `SOURCES: { name, kind: 'domains' | 'urls', url, license, enabled }[]`, `fetchText(url): Promise<string>`, `fetchTrancoTop(n): Promise<string[]>`
  - `build/lists-lib.js`: `parseDomainList(text): string[]`, `parseUrlList(text): string[]` (normalized), `filterDomains(domains, { popular: Set<string>, official: string[] }): string[]`, `checkGates({ previous, counts, domainSet, probes }): string[]`, `fileId(date): string`, `packFile(file, values): Promise<{ meta: { file, sha256, count }, bytes: Uint8Array }>`, `assembleRelease({ now, domains, urls, popular, previous, sources }): Promise<{ manifest, files }>`, `downloadPrevious(baseUrl): Promise<previous | null>`, `REBASE_AFTER_MS`, `REBASE_DELTA_RATIO`
  - Manifest (schema 1):
    ```json
    {
      "schema": 1, "version": "20261213T030000Z", "created": "2026-12-13T03:00:00.000Z",
      "counts": { "domains": 0, "urls": 0, "popular": 0 },
      "base": { "id": "…", "created": "…", "files": { "domains": {"file":"…","sha256":"…","count":0}, "urls": {…} } },
      "delta": null,
      "popular": { "file": "…", "sha256": "…", "count": 0 },
      "sources": [ { "name": "…", "url": "…", "license": "…" } ]
    }
    ```
    `delta`, when present: `{ "files": { "domainsAdded", "domainsRemoved", "urlsAdded", "urlsRemoved" } }`, each a file meta.
  - `previous` (from `downloadPrevious`): `{ manifest, domainsBase: BigUint64Array, urlsBase: BigUint64Array, baseFiles: { meta, bytes }[] }`

- [ ] **Step 1: Write the failing test `test/lists-lib.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDomainList, parseUrlList, filterDomains, checkGates, assembleRelease, REBASE_DELTA_RATIO } from '../build/lists-lib.js';
import { fingerprintAll, fingerprint, FingerprintSet, sha256Hex, fromBuffer } from '../extension/engine/fingerprint.js';

test('parseDomainList skips comments and junk, strips www', () => {
  assert.deepEqual(parseDomainList('# comment\n\nWWW.Evil.com\nbad domain!\nxn--pypal-4ve.com\n'), ['evil.com', 'xn--pypal-4ve.com']);
});

test('parseUrlList keeps web links only, normalized', () => {
  assert.deepEqual(
    parseUrlList('http://Evil.com/Login/\nftp://files.example/x\nevil.org/path\nnot a url\n'),
    ['evil.com/Login', 'evil.org/path'],
  );
});

test('filterDomains drops popular and official domains, keeps the rest', () => {
  const kept = filterDomains(
    ['sites.google.com', 'login.microsoftonline.com', 'evil.blogspot.com', 'paypa1.com', 'tiny-gov-site.gov.ph'],
    { popular: new Set(['google.com', 'blogspot.com']), official: ['microsoftonline.com', 'tiny-gov-site.gov.ph'] },
  );
  assert.deepEqual(kept, ['evil.blogspot.com', 'paypa1.com']);
});

test('gates catch big swings and blocked top sites', async () => {
  const domainSet = new FingerprintSet(await fingerprintAll(['google.com']));
  const probes = [{ domain: 'google.com', fp: await fingerprint('google.com') }];
  const previous = { counts: { domains: 1000, urls: 1000 } };
  assert.deepEqual(checkGates({ previous, counts: { domains: 1000, urls: 1000 }, domainSet: new FingerprintSet(), probes }), []);
  assert.equal(checkGates({ previous, counts: { domains: 400, urls: 1000 }, domainSet: new FingerprintSet(), probes }).length, 1);
  assert.equal(checkGates({ previous, counts: { domains: 1000, urls: 3500 }, domainSet: new FingerprintSet(), probes }).length, 1);
  assert.deepEqual(checkGates({ previous: null, counts: { domains: 5, urls: 5 }, domainSet, probes }), ['google.com would be blocked']);
});

test('assembleRelease: fresh base, then a delta against it', async () => {
  const sources = [{ name: 's', url: 'u', license: 'l' }];
  const day1 = new Date('2026-12-13T03:00:00Z');
  const domains = await fingerprintAll(['a.com', 'b.com', 'c.com', 'd.com', 'e.com']);
  const urls = await fingerprintAll(['a.com/x']);
  const popular = await fingerprintAll(['google.com']);
  const first = await assembleRelease({ now: day1, domains, urls, popular, previous: null, sources });
  assert.equal(first.manifest.delta, null);
  assert.equal(first.manifest.counts.domains, 5);
  for (const f of first.files) assert.equal(await sha256Hex(f.bytes), f.meta.sha256);

  const baseFiles = first.files.filter((f) => f.meta.file.includes('-base-'));
  const previous = {
    manifest: first.manifest,
    domainsBase: fromBuffer(baseFiles.find((f) => f.meta.file.startsWith('domains')).bytes),
    urlsBase: fromBuffer(baseFiles.find((f) => f.meta.file.startsWith('urls')).bytes),
    baseFiles,
  };
  const day1later = new Date('2026-12-13T06:00:00Z');
  const domains2 = await fingerprintAll(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com']);
  const second = await assembleRelease({ now: day1later, domains: domains2, urls, popular, previous, sources });
  assert.equal(second.manifest.base.id, first.manifest.base.id);
  assert.equal(second.manifest.delta.files.domainsAdded.count, 1);
  assert.equal(second.manifest.delta.files.domainsRemoved.count, 0);
  assert.ok(second.files.some((f) => f.meta.file === first.manifest.base.files.domains.file), 'base re-published');

  const allNew = await fingerprintAll(['v.com', 'w.com', 'x.com', 'y.com', 'z.com']);
  const third = await assembleRelease({ now: day1later, domains: allNew, urls, popular, previous, sources });
  assert.equal(third.manifest.delta, null, `changes above ${REBASE_DELTA_RATIO} force a new base`);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test test/lists-lib.test.js`
Expected: FAIL, `Cannot find module '.../build/lists-lib.js'`.

- [ ] **Step 3: Write `build/sources.js`**

```js
// Where the lists come from. Terms were checked on 2026-12-13 (see NOTICE).
// OpenPhish (personal use only) and PhishTank (shared API key) are deliberately not used.
export const SOURCES = [
  {
    name: 'Phishing.Database (active domains)', kind: 'domains', license: 'MIT', enabled: true,
    url: 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE.txt',
  },
  {
    name: 'Phishing.Database (active links)', kind: 'urls', license: 'MIT', enabled: true,
    url: 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-links-ACTIVE.txt',
  },
  {
    name: 'Phishing Army (extended)', kind: 'domains', license: 'https://phishing.army/license/', enabled: true,
    url: 'https://phishing.army/download/phishing_army_blocklist_extended.txt',
  },
];

export async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

// Tranco (https://tranco-list.eu): research ranking of the most popular sites.
export async function fetchTrancoTop(n) {
  const latest = JSON.parse(await fetchText('https://tranco-list.eu/api/lists/date/latest'));
  const text = await fetchText(latest.download);
  return text.trim().split('\n').slice(0, n).map((line) => line.trim().split(',')[1]);
}
```

- [ ] **Step 4: Write `build/lists-lib.js`**

```js
// Pure building blocks of the list build. build-lists.js wires them to the network.
import { registrableDomain, hostLevels } from '../extension/engine/domain.js';
import { normalizeDomain, normalizeUrl, diff, toBuffer, fromBuffer, sha256Hex } from '../extension/engine/fingerprint.js';

export const REBASE_AFTER_MS = 7 * 24 * 3600 * 1000; // new base at least weekly
export const REBASE_DELTA_RATIO = 0.25; // ...or when changes exceed 25% of the base

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/;

export function parseDomainList(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith('#')) continue;
    const domain = normalizeDomain(line.split(/\s/)[0]);
    if (HOSTNAME.test(domain)) out.push(domain);
  }
  return out;
}

export function parseUrlList(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let url;
    try {
      url = new URL(line.includes('://') ? line : `http://${line}`);
    } catch {
      continue;
    }
    if (url.protocol === 'http:' || url.protocol === 'https:') out.push(normalizeUrl(url.href));
  }
  return out;
}

// Domain entries for popular or official sites are dropped (they'd block a whole real site).
// Full-URL entries are kept elsewhere, so one listed page on a popular host still blocks.
export function filterDomains(domains, { popular, official }) {
  const officialSet = new Set(official);
  return domains.filter((d) => {
    const reg = registrableDomain(d);
    if (!reg || popular.has(reg)) return false;
    return !hostLevels(d).some((level) => officialSet.has(level));
  });
}

export function checkGates({ previous, counts, domainSet, probes }) {
  const failures = [];
  if (previous) {
    for (const key of ['domains', 'urls']) {
      const before = previous.counts[key];
      const now = counts[key];
      if (before > 0 && (now < before * 0.5 || now > before * 3)) {
        failures.push(`${key}: ${before} → ${now} entries (outside 50%–300% of the previous build)`);
      }
    }
  }
  for (const { domain, fp } of probes) if (domainSet.has(fp)) failures.push(`${domain} would be blocked`);
  return failures;
}

export const fileId = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

export async function packFile(file, values) {
  const bytes = new Uint8Array(toBuffer(values));
  return { meta: { file, sha256: await sha256Hex(bytes), count: values.length }, bytes };
}

export async function assembleRelease({ now, domains, urls, popular, previous, sources }) {
  const id = fileId(now);
  const files = [];
  const add = async (file, values) => {
    const packed = await packFile(file, values);
    files.push(packed);
    return packed.meta;
  };

  let base = null;
  let delta = null;
  if (previous && now - Date.parse(previous.manifest.base.created) < REBASE_AFTER_MS) {
    const d = diff(previous.domainsBase, domains);
    const u = diff(previous.urlsBase, urls);
    const changed = d.added.length + d.removed.length + u.added.length + u.removed.length;
    const baseSize = previous.domainsBase.length + previous.urlsBase.length;
    if (changed <= baseSize * REBASE_DELTA_RATIO) {
      base = previous.manifest.base;
      files.push(...previous.baseFiles); // the Pages deploy replaces the whole site, so re-publish the base
      delta = {
        files: {
          domainsAdded: await add(`domains-added-${id}.bin`, d.added),
          domainsRemoved: await add(`domains-removed-${id}.bin`, d.removed),
          urlsAdded: await add(`urls-added-${id}.bin`, u.added),
          urlsRemoved: await add(`urls-removed-${id}.bin`, u.removed),
        },
      };
    }
  }
  if (!base) {
    base = {
      id,
      created: now.toISOString(),
      files: { domains: await add(`domains-base-${id}.bin`, domains), urls: await add(`urls-base-${id}.bin`, urls) },
    };
  }

  const manifest = {
    schema: 1,
    version: id,
    created: now.toISOString(),
    counts: { domains: domains.length, urls: urls.length, popular: popular.length },
    base,
    delta,
    popular: await add(`popular-${id}.bin`, popular),
    sources,
  };
  return { manifest, files };
}

// The currently published release, or null if nothing is published yet.
export async function downloadPrevious(baseUrl) {
  const res = await fetch(`${baseUrl}manifest.json`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`previous manifest: HTTP ${res.status}`);
  const manifest = await res.json();
  const get = async (meta) => {
    const r = await fetch(baseUrl + meta.file);
    if (!r.ok) throw new Error(`${meta.file}: HTTP ${r.status}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if ((await sha256Hex(bytes)) !== meta.sha256) throw new Error(`${meta.file}: checksum mismatch`);
    return { meta, bytes };
  };
  const domainsFile = await get(manifest.base.files.domains);
  const urlsFile = await get(manifest.base.files.urls);
  return { manifest, domainsBase: fromBuffer(domainsFile.bytes), urlsBase: fromBuffer(urlsFile.bytes), baseFiles: [domainsFile, urlsFile] };
}
```

- [ ] **Step 5: Run the test and confirm it passes**

Run: `node --test test/lists-lib.test.js`
Expected: all pass.

- [ ] **Step 6: Write `build/build-lists.js`**

```js
// Builds the published phishing lists. Run by .github/workflows/lists.yml every 3 hours.
// Usage: node build/build-lists.js --out site/lists [--previous https://…/lists/]
// Exits non-zero, writing nothing, if a source fails or a publish gate trips.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { SOURCES, fetchText, fetchTrancoTop } from './sources.js';
import { parseDomainList, parseUrlList, filterDomains, checkGates, assembleRelease, downloadPrevious } from './lists-lib.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { allOfficialDomains } from '../extension/engine/brands/index.js';
import { fingerprintAll, fingerprint, FingerprintSet } from '../extension/engine/fingerprint.js';

const { values: args } = parseArgs({ options: { out: { type: 'string' }, previous: { type: 'string' } } });
if (!args.out) throw new Error('--out is required');

const enabled = SOURCES.filter((s) => s.enabled);
console.log('Downloading sources…');
const texts = await Promise.all(enabled.map((s) => fetchText(s.url)));
const top = await fetchTrancoTop(100_000);
const popularRegs = [...new Set(top.map(registrableDomain).filter(Boolean))];
const official = allOfficialDomains();

const rawDomains = enabled.flatMap((s, i) => (s.kind === 'domains' ? parseDomainList(texts[i]) : []));
const rawUrls = enabled.flatMap((s, i) => (s.kind === 'urls' ? parseUrlList(texts[i]) : []));
const keptDomains = filterDomains([...new Set(rawDomains)], { popular: new Set(popularRegs), official });
console.log(`Domains: ${rawDomains.length} raw → ${keptDomains.length} kept. URLs: ${rawUrls.length}.`);

const domains = await fingerprintAll(keptDomains);
const urls = await fingerprintAll(rawUrls);
const popular = await fingerprintAll(popularRegs);

const previous = args.previous ? await downloadPrevious(args.previous) : null;
const probeNames = [...new Set([...top.slice(0, 1000).map(registrableDomain).filter(Boolean), ...official])];
const probes = await Promise.all(probeNames.map(async (domain) => ({ domain, fp: await fingerprint(domain) })));
const failures = checkGates({
  previous: previous?.manifest ?? null,
  counts: { domains: domains.length, urls: urls.length },
  domainSet: new FingerprintSet(domains),
  probes,
});
if (failures.length) {
  console.error(`Publish gates failed, keeping the previous list:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}

const sources = enabled.map(({ name, url, license }) => ({ name, url, license }));
const { manifest, files } = await assembleRelease({ now: new Date(), domains, urls, popular, previous, sources });

await mkdir(args.out, { recursive: true });
for (const f of files) await writeFile(path.join(args.out, f.meta.file), f.bytes);
await writeFile(path.join(args.out, 'manifest.json'), JSON.stringify(manifest, null, 2));

const deltaBytes = manifest.delta ? Object.values(manifest.delta.files).reduce((s, m) => s + m.count * 8, 0) : 0;
console.log(`Published ${manifest.version}: base ${manifest.base.id}, ${manifest.delta ? `delta ${(deltaBytes / 1e6).toFixed(2)} MB` : 'new base'}.`);
if (deltaBytes > 2e6) console.warn('Delta is over the 2 MB target; it will shrink after the next weekly base.');
```

- [ ] **Step 7: Write `build/update-popular.js`**

```js
// Regenerates extension/data/popular.bin: the top-100k safeguard bundled for first runs,
// before the first list download. Run before each release: npm run update:popular
import { mkdir, writeFile } from 'node:fs/promises';
import { fetchTrancoTop } from './sources.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { fingerprintAll, toBuffer } from '../extension/engine/fingerprint.js';

const regs = [...new Set((await fetchTrancoTop(100_000)).map(registrableDomain).filter(Boolean))];
const values = await fingerprintAll(regs);
await mkdir(new URL('../extension/data/', import.meta.url), { recursive: true });
await writeFile(new URL('../extension/data/popular.bin', import.meta.url), new Uint8Array(toBuffer(values)));
console.log(`Wrote ${values.length} popular domains.`);
```

- [ ] **Step 8: Run both scripts for real**

Run:
```
npm run update:popular
node build/build-lists.js --out site/lists
npm run check:brands
```
Expected:
- `Wrote 9xxxx popular domains.` and `extension/data/popular.bin` (about 800 KB) exists.
- `Domains: … raw → … kept. URLs: …` then `Published …: base …, new base.` and `site/lists/` holds `manifest.json` plus 5 `.bin` files. `site/` is git-ignored.
- `check:brands` ends with `All official domains are in the top 1M.`

- [ ] **Step 9: Commit** (only if the user approved committing)

```
git add build/sources.js build/lists-lib.js build/build-lists.js build/update-popular.js extension/data/popular.bin test/lists-lib.test.js
git commit -m "feat: phishing list build pipeline with base/delta and publish gates"
```

---

### Task 8: List storage and updates in the extension

**Files:**
- Create: `extension/config.js`, `extension/background/idb.js`, `extension/background/lists.js`
- Test: `test/lists-client.test.js`

**Interfaces:**
- Consumes: `FingerprintSet`, `fingerprint`, `normalizeDomain`, `normalizeUrl`, `fromBuffer`, `sha256Hex`, `applyDelta` (Task 6); `hostLevels`, `registrableDomain` (Task 1); the manifest format (Task 7).
- Produces:
  - `extension/config.js`: `LIST_BASE_URL: string`, `REPO_URL: string`
  - `extension/background/lists.js`: `planUpdate(stored, manifest): { needBase: boolean } | null`, `verify(bytes: Uint8Array, meta): Promise<void>` (throws on mismatch), `init(): Promise<void>`, `update(): Promise<boolean>`, `isListed(href): Promise<boolean>`, `isPopular(host): Promise<boolean>`, `status(): { created: string, count: number } | null`
  - Stored record (IndexedDB key `lists`): `{ version, created, baseId, popularSha, domainsBase, urlsBase, domains, urls, popular, counts }`
  - Test hook: `chrome.storage.local` key `listBaseUrl` overrides `LIST_BASE_URL`.

- [ ] **Step 1: Write the failing test `test/lists-client.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { planUpdate, verify } from '../extension/background/lists.js';
import { sha256Hex } from '../extension/engine/fingerprint.js';

const manifest = { version: 'v2', base: { id: 'b1' }, delta: null, popular: { sha256: 'p' } };

test('planUpdate', () => {
  assert.deepEqual(planUpdate(null, manifest), { needBase: true });
  assert.equal(planUpdate({ version: 'v2', baseId: 'b1' }, manifest), null);
  assert.deepEqual(planUpdate({ version: 'v1', baseId: 'b1' }, manifest), { needBase: false });
  assert.deepEqual(planUpdate({ version: 'v1', baseId: 'b0' }, manifest), { needBase: true });
});

test('verify accepts matching files and rejects corrupted ones', async () => {
  const bytes = new Uint8Array(16).fill(7);
  const meta = { file: 'x.bin', sha256: await sha256Hex(bytes), count: 2 };
  await verify(bytes, meta);
  await assert.rejects(verify(bytes, { ...meta, sha256: '0'.repeat(64) }), /checksum/i);
  await assert.rejects(verify(bytes, { ...meta, count: 3 }), /size/i);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test test/lists-client.test.js`
Expected: FAIL, `Cannot find module '.../background/lists.js'`.

- [ ] **Step 3: Write `extension/config.js`**

```js
// Published by .github/workflows/lists.yml to the repo's GitHub Pages site.
export const LIST_BASE_URL = 'https://imtona44.github.io/phish-detector/lists/';
export const REPO_URL = 'https://github.com/imtona44/phish-detector';
```

- [ ] **Step 4: Write `extension/background/idb.js`**

```js
// Minimal IndexedDB key-value store (lists are too big for chrome.storage).
const DB = 'phish-detector';
const STORE = 'kv';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPut(key, value) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
```

- [ ] **Step 5: Write `extension/background/lists.js`**

```js
// Holds the phishing lists in memory, keeps them updated, and answers lookups.
// Nothing about visited pages ever leaves the device: lookups are local.
import { FingerprintSet, fingerprint, normalizeDomain, normalizeUrl, fromBuffer, sha256Hex, applyDelta } from '../engine/fingerprint.js';
import { hostLevels, registrableDomain } from '../engine/domain.js';
import { idbGet, idbPut } from './idb.js';
import { LIST_BASE_URL } from '../config.js';

let state = { record: null, domains: new FingerprintSet(), urls: new FingerprintSet(), popular: new FingerprintSet() };

export function planUpdate(stored, manifest) {
  if (stored?.version === manifest.version) return null;
  return { needBase: !stored || stored.baseId !== manifest.base.id };
}

export async function verify(bytes, meta) {
  if (bytes.byteLength !== meta.count * 8) throw new Error(`${meta.file}: size ${bytes.byteLength}, expected ${meta.count * 8}`);
  if ((await sha256Hex(bytes)) !== meta.sha256) throw new Error(`${meta.file}: checksum mismatch`);
}

function useRecord(record) {
  state = {
    record,
    domains: new FingerprintSet(record.domains),
    urls: new FingerprintSet(record.urls),
    popular: new FingerprintSet(record.popular),
  };
}

export async function init() {
  const record = await idbGet('lists');
  if (record) {
    useRecord(record);
    return;
  }
  // First run: no list yet, but the top-100k safeguard must work from the first page.
  try {
    const res = await fetch(chrome.runtime.getURL('data/popular.bin'));
    state.popular = new FingerprintSet(fromBuffer(await res.arrayBuffer()));
  } catch (e) {
    console.warn('Bundled popular list missing', e);
  }
}

async function baseUrl() {
  const { listBaseUrl } = await chrome.storage.local.get('listBaseUrl');
  return listBaseUrl ?? LIST_BASE_URL;
}

async function fetchOk(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

// Downloads and verifies everything first; the old list stays in use if anything fails.
export async function update() {
  const base = await baseUrl();
  const manifest = await (await fetchOk(`${base}manifest.json`)).json();
  const stored = state.record;
  const plan = planUpdate(stored, manifest);
  if (!plan) return false;

  const get = async (meta) => {
    const bytes = new Uint8Array(await (await fetchOk(base + meta.file)).arrayBuffer());
    await verify(bytes, meta);
    return fromBuffer(bytes);
  };
  const domainsBase = plan.needBase ? await get(manifest.base.files.domains) : stored.domainsBase;
  const urlsBase = plan.needBase ? await get(manifest.base.files.urls) : stored.urlsBase;
  let domains = domainsBase;
  let urls = urlsBase;
  if (manifest.delta) {
    const f = manifest.delta.files;
    domains = applyDelta(domainsBase, await get(f.domainsAdded), await get(f.domainsRemoved));
    urls = applyDelta(urlsBase, await get(f.urlsAdded), await get(f.urlsRemoved));
  }
  const popular = stored?.popularSha === manifest.popular.sha256 ? stored.popular : await get(manifest.popular);

  const record = {
    version: manifest.version,
    created: manifest.created,
    baseId: manifest.base.id,
    popularSha: manifest.popular.sha256,
    domainsBase, urlsBase, domains, urls, popular,
    counts: manifest.counts,
  };
  await idbPut('lists', record);
  useRecord(record);
  return true;
}

export async function isListed(href) {
  if (state.urls.has(await fingerprint(normalizeUrl(href)))) return true;
  for (const level of hostLevels(new URL(href).hostname)) {
    if (state.domains.has(await fingerprint(normalizeDomain(level)))) return true;
  }
  return false;
}

export async function isPopular(host) {
  const reg = registrableDomain(host);
  return reg ? state.popular.has(await fingerprint(reg)) : false;
}

export function status() {
  const r = state.record;
  return r ? { created: r.created, count: r.counts.domains + r.counts.urls } : null;
}
```

- [ ] **Step 6: Run tests and confirm they pass**

Run: `node --test test/lists-client.test.js`
Expected: all pass. (`lists.js` only touches `chrome`/`indexedDB` inside functions, so importing it in Node is safe.)

- [ ] **Step 7: Commit** (only if the user approved committing)

```
git add extension/config.js extension/background/idb.js extension/background/lists.js test/lists-client.test.js
git commit -m "feat: on-device list storage with verified updates"
```

---

### Task 9: Background wiring, content script, manifest; remove v1

**Files:**
- Create: `extension/background/evaluate.js`, `extension/background/allowlist.js`, `extension/background/service-worker.js`, `extension/content/content.js`, `extension/manifest.json`
- Delete: root `manifest.json`, `checks.js`, `content.js`, `service-worker.js`, `popup.html`, `popup.js`, `test/checks.test.js`, `scripts/`, `test-pages/`
- Test: `test/evaluate.test.js`

**Interfaces:**
- Consumes: `urlEvidence`, `pageEvidence` (Tasks 3–4); `decide` (Task 5); `registrableDomain` (Task 1); `lists` module API (Task 8); `isSensitiveField` (Task 4).
- Produces:
  - `evaluate({ href, facts?, moment, lists }): Promise<{ action, evidence }>`. `lists` is any object with `isListed(href)` and `isPopular(host)`.
  - `allowlist.js`: `isAllowed(href)`, `allow(href)`, `revoke(href)`, keyed by hostname, stored in `chrome.storage.session` key `allowedHosts`
  - Messages to the service worker:
    - `{ type: 'sensitive-focus', url, facts }` from the content script → `{ action }`
    - `{ type: 'allow', url }`, `{ type: 'revoke', url }` from extension pages → `{ ok: true }`
    - `{ type: 'status', url }` from the popup → `{ state: 'ok' | 'allowed' | 'unsupported', list: { created, count } | null }`
  - Block page URL: `ui/block.html?url=<href>&moment=<1|2>&ev=<JSON evidence array>`
  - `globalThis.updateListsNow()` in the service worker (used by the e2e tests)

- [ ] **Step 1: Write the failing test `test/evaluate.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../extension/background/evaluate.js';

const fakeLists = ({ listed = [], popular = [] } = {}) => ({
  isListed: async (href) => listed.includes(href),
  isPopular: async (host) => popular.includes(host),
});
const facts = { title: 'أبشر - تسجيل الدخول', headings: [], formAction: '/submit' };

test('impersonation blocks at moment 1', async () => {
  const v = await evaluate({ href: 'https://www.roblox.com.et/', moment: 1, lists: fakeLists() });
  assert.equal(v.action, 'block');
  assert.equal(v.evidence[0].code, 'brand-unofficial-domain');
});

test('risk-only site loads, then blocks at moment 2', async () => {
  const lists = fakeLists();
  assert.equal((await evaluate({ href: 'https://absher-gov.com/login', moment: 1, lists })).action, 'allow');
  const v = await evaluate({ href: 'https://absher-gov.com/login', facts, moment: 2, lists });
  assert.equal(v.action, 'block');
  assert.deepEqual(v.evidence.map((e) => e.code).sort(), ['brand-in-page', 'brand-with-words', 'fake-gov']);
});

test('a listed page blocks even on a popular, official host', async () => {
  const href = 'https://docs.google.com/forms/fake';
  const v = await evaluate({ href, moment: 1, lists: fakeLists({ listed: [href], popular: ['docs.google.com'] }) });
  assert.equal(v.action, 'block');
  assert.equal(v.evidence[0].code, 'listed');
});

test('popular sites never block at moment 2 without a list match', async () => {
  const v = await evaluate({ href: 'https://mobile.de/login', facts, moment: 2, lists: fakeLists({ popular: ['mobile.de'] }) });
  assert.equal(v.action, 'allow');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test test/evaluate.test.js`
Expected: FAIL, `Cannot find module '.../background/evaluate.js'`.

- [ ] **Step 3: Write `extension/background/evaluate.js`**

```js
// Collects evidence for a URL (and page facts at moment 2), adds list matches, decides.
import { urlEvidence, pageEvidence } from '../engine/evidence.js';
import { decide } from '../engine/verdict.js';
import { registrableDomain } from '../engine/domain.js';

export async function evaluate({ href, facts = null, moment, lists }) {
  const host = new URL(href).hostname.toLowerCase();
  const popular = await lists.isPopular(host);
  const evidence = urlEvidence(href, { popular });
  if (await lists.isListed(href)) {
    // A listed URL can be one page on a big site (docs.google.com/forms/…), so the message
    // names "this address", never the whole domain.
    evidence.unshift({ code: 'listed', kind: 'hard', params: { domain: registrableDomain(host) ?? host } });
  }
  if (facts) evidence.push(...pageEvidence(facts, href));
  return decide({ evidence, popular, moment });
}
```

(The test's fake `isPopular('docs.google.com')` matches on host; the real `lists.isPopular` uses the registrable domain internally. Both satisfy the same interface.)

- [ ] **Step 4: Run the test and confirm it passes**

Run: `node --test test/evaluate.test.js`
Expected: all pass.

- [ ] **Step 5: Write `extension/background/allowlist.js`**

```js
// Sites the user chose to open despite a block. storage.session empties when the browser closes.
const KEY = 'allowedHosts';
const hostOf = (href) => new URL(href).hostname;

async function hosts() {
  return (await chrome.storage.session.get(KEY))[KEY] ?? [];
}

export async function isAllowed(href) {
  return (await hosts()).includes(hostOf(href));
}

export async function allow(href) {
  const list = await hosts();
  if (!list.includes(hostOf(href))) await chrome.storage.session.set({ [KEY]: [...list, hostOf(href)] });
}

export async function revoke(href) {
  await chrome.storage.session.set({ [KEY]: (await hosts()).filter((h) => h !== hostOf(href)) });
}
```

- [ ] **Step 6: Write `extension/background/service-worker.js`**

```js
import { evaluate } from './evaluate.js';
import * as lists from './lists.js';
import * as allowlist from './allowlist.js';

const BLOCK_PAGE = chrome.runtime.getURL('ui/block.html');
const EXTENSION_ORIGIN = chrome.runtime.getURL('');
const isWeb = (url) => /^https?:/i.test(url ?? '');
const ready = lists.init().catch((e) => console.error('Loading lists failed', e));

// ---- List updates: every 3 hours, and shortly after install/startup ----
function scheduleUpdates() {
  chrome.alarms.create('update-lists', { delayInMinutes: 0.1, periodInMinutes: 180 });
}
chrome.runtime.onInstalled.addListener(scheduleUpdates);
chrome.runtime.onStartup.addListener(scheduleUpdates);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'update-lists') updateLists();
});

async function updateLists() {
  await ready;
  try {
    await lists.update();
  } catch (e) {
    console.warn('List update failed; keeping the current list.', e);
  }
}
globalThis.updateListsNow = updateLists; // used by the end-to-end tests

function showBlockPage(tabId, url, verdict, moment) {
  const params = new URLSearchParams({ url, moment: String(moment), ev: JSON.stringify(verdict.evidence) });
  return chrome.tabs.update(tabId, { url: `${BLOCK_PAGE}?${params}` });
}

// ---- Moment 1: before a page loads ----
chrome.webNavigation.onBeforeNavigate.addListener(async ({ tabId, frameId, url }) => {
  if (frameId !== 0 || !isWeb(url)) return;
  await ready;
  if (await allowlist.isAllowed(url)) return;
  const verdict = await evaluate({ href: url, moment: 1, lists });
  if (verdict.action === 'block') await showBlockPage(tabId, url, verdict, 1);
});

// ---- Badge: red "!" while on a site the user allowed past a block ----
chrome.webNavigation.onCommitted.addListener(async ({ tabId, frameId, url }) => {
  if (frameId !== 0) return;
  const allowed = isWeb(url) && (await allowlist.isAllowed(url));
  await chrome.action.setBadgeText({ tabId, text: allowed ? '!' : '' });
  if (allowed) await chrome.action.setBadgeBackgroundColor({ tabId, color: '#d93025' });
});

// ---- Messages: moment 2 from content scripts; allow/revoke/status from extension pages ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => {
    console.error(e);
    sendResponse({ error: String(e) });
  });
  return true;
});

async function handle(msg, sender) {
  await ready;
  const fromExtensionPage = sender.url?.startsWith(EXTENSION_ORIGIN);
  switch (msg.type) {
    case 'sensitive-focus': {
      const tabId = sender.tab?.id;
      if (tabId == null || !isWeb(msg.url) || (await allowlist.isAllowed(msg.url))) return { action: 'allow' };
      const verdict = await evaluate({ href: msg.url, facts: msg.facts, moment: 2, lists });
      if (verdict.action === 'block') await showBlockPage(tabId, msg.url, verdict, 2);
      return { action: verdict.action };
    }
    case 'allow':
      if (!fromExtensionPage || !isWeb(msg.url)) return { error: 'not allowed' };
      await allowlist.allow(msg.url);
      return { ok: true };
    case 'revoke':
      if (!fromExtensionPage || !isWeb(msg.url)) return { error: 'not allowed' };
      await allowlist.revoke(msg.url);
      return { ok: true };
    case 'status': {
      if (!fromExtensionPage) return { error: 'not allowed' };
      const state = !isWeb(msg.url) ? 'unsupported' : (await allowlist.isAllowed(msg.url)) ? 'allowed' : 'ok';
      return { state, list: lists.status() };
    }
    default:
      return { error: `unknown message ${msg.type}` };
  }
}
```

- [ ] **Step 7: Write `extension/content/content.js`**

```js
// Thin fact extractor. On the first focus of a sensitive field, sends the page facts to the
// service worker, which decides (moment 2) and redirects the tab if needed.
(() => {
  let asked = false;

  const factsFor = (field) => ({
    title: document.title.slice(0, 300),
    headings: [...document.querySelectorAll('h1, h2')].slice(0, 5).map((h) => h.textContent.trim().slice(0, 200)),
    formAction: field.form ? field.form.getAttribute('action') || location.href : null,
  });

  document.addEventListener('focusin', (event) => {
    const el = event.target;
    if (asked || !(el instanceof HTMLInputElement) || !globalThis.isSensitiveField(el)) return;
    asked = true;
    chrome.runtime.sendMessage({ type: 'sensitive-focus', url: location.href, facts: factsFor(el) });
  }, true);
})();
```

- [ ] **Step 8: Write `extension/manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "__MSG_appName__",
  "description": "__MSG_appDescription__",
  "version": "2.0.0",
  "default_locale": "en",
  "minimum_chrome_version": "116",
  "background": {
    "service_worker": "background/service-worker.js",
    "type": "module"
  },
  "permissions": ["storage", "alarms", "webNavigation"],
  "host_permissions": ["<all_urls>"],
  "content_scripts": [
    {
      "matches": ["http://*/*", "https://*/*"],
      "js": ["content/sensitive.js", "content/content.js"],
      "run_at": "document_start"
    }
  ],
  "action": {
    "default_popup": "ui/popup.html",
    "default_title": "__MSG_appName__"
  }
}
```

- [ ] **Step 9: Remove the v1 files**

```
rm -f manifest.json checks.js content.js service-worker.js popup.html popup.js test/checks.test.js
rm -rf scripts test-pages
```

- [ ] **Step 10: Run the whole unit suite**

Run: `npm test`
Expected: every `test/*.test.js` file passes, and no v1 test remains.

- [ ] **Step 11: Commit** (only if the user approved committing)

```
git add -A extension test/evaluate.test.js
git add -u
git commit -m "feat: service worker with two-moment blocking; remove v1"
```

---

### Task 10: Blocking page, popup and translations

**Files:**
- Create: `extension/_locales/en/messages.json`, `extension/ui/messages.js`, `extension/ui/block.html`, `extension/ui/block.js`, `extension/ui/block.css`, `extension/ui/popup.html`, `extension/ui/popup.js`, `extension/ui/popup.css`

**Interfaces:**
- Consumes: block page URL format, the `allow`/`revoke`/`status` messages (Task 9), `REPO_URL` (Task 8), evidence codes and params (Tasks 3, 4, 9).
- Produces: `ui/messages.js`: `evidenceText(ev): string`, `localize(root?)` (fills every `[data-i18n]` element), `listAgeText(createdIso): string`. Each evidence message key is `ev_<code with - replaced by _>`, with substitutions in the fixed order `[domain, brand, official, target, host]`.

- [ ] **Step 1: Write `extension/_locales/en/messages.json`**

```json
{
  "appName": { "message": "Phish Detector" },
  "appDescription": { "message": "Blocks phishing sites before you hand over passwords or card details, and explains why." },

  "blockTitle": { "message": "This is likely a phishing site" },
  "moment2Intro": { "message": "You were about to enter sensitive information on a site that looks suspicious:" },
  "goBack": { "message": "Go back" },
  "goToSite": { "message": "Go to $SITE$", "placeholders": { "site": { "content": "$1" } } },
  "details": { "message": "Details" },
  "detailsAddress": { "message": "Address" },
  "detailsCheck": { "message": "Checks that fired" },
  "detailsCredit": { "message": "Phishing lists" },
  "creditText": { "message": "Phishing.Database (MIT) and Phishing Army" },
  "understandRisk": { "message": "I understand the risk" },
  "ackLabel": { "message": "I understand this site may steal my passwords or money" },
  "proceed": { "message": "Proceed anyway" },
  "reportMistake": { "message": "Report a mistake" },

  "ev_listed": {
    "message": "This address is on a list of reported phishing sites.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_lookalike": {
    "message": "$DOMAIN$ looks like $BRAND$ but isn't. $BRAND$'s real site is $OFFICIAL$.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_brand_unofficial_domain": {
    "message": "$DOMAIN$ is pretending to be $BRAND$. $BRAND$'s real site is $OFFICIAL$.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_brand_in_subdomain": {
    "message": "This address puts \"$BRAND$\" in front to look official, but the site is really $DOMAIN$. $BRAND$'s real site is $OFFICIAL$.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_brand_with_words": {
    "message": "$DOMAIN$ uses $BRAND$'s name but isn't $BRAND$. $BRAND$'s real site is $OFFICIAL$.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_brand_in_page": {
    "message": "This page claims to be $BRAND$, but $DOMAIN$ isn't an official $BRAND$ site.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_form_elsewhere": {
    "message": "This form would send what you type to $TARGET$, a different site.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_fake_gov": {
    "message": "$DOMAIN$ uses \"gov\" in its address but isn't a government site.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_ip_host": {
    "message": "This site uses a bare number address ($HOST$) instead of a name. Real login pages almost never do.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },
  "ev_punycode": {
    "message": "$HOST$ uses look-alike characters that can imitate a real address.",
    "placeholders": { "domain": { "content": "$1" }, "brand": { "content": "$2" }, "official": { "content": "$3" }, "target": { "content": "$4" }, "host": { "content": "$5" } }
  },

  "popupOk": { "message": "No threats found on this site" },
  "popupAllowed": { "message": "You allowed this site until the browser closes" },
  "popupUndo": { "message": "Undo" },
  "popupUnsupported": { "message": "This page can't be checked" },
  "popupListAge": {
    "message": "Phishing list updated $AGE$ · $COUNT$ sites",
    "placeholders": { "age": { "content": "$1" }, "count": { "content": "$2" } }
  },
  "popupListMissing": { "message": "Phishing list not downloaded yet. Built-in checks are active." },
  "ageMinutes": { "message": "$N$ min ago", "placeholders": { "n": { "content": "$1" } } },
  "ageHours": { "message": "$N$ h ago", "placeholders": { "n": { "content": "$1" } } },
  "ageDays": { "message": "$N$ days ago", "placeholders": { "n": { "content": "$1" } } }
}
```

- [ ] **Step 2: Write `extension/ui/messages.js`**

```js
// Translation helpers. All user-facing text comes from _locales/<lang>/messages.json.
const ORDER = ['domain', 'brand', 'official', 'target', 'host'];

export function evidenceText(ev) {
  const key = `ev_${ev.code.replaceAll('-', '_')}`;
  return chrome.i18n.getMessage(key, ORDER.map((k) => String(ev.params?.[k] ?? '')));
}

export function localize(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = chrome.i18n.getMessage(el.dataset.i18n);
}

export function listAgeText(createdIso) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(createdIso)) / 60000));
  if (minutes < 60) return chrome.i18n.getMessage('ageMinutes', [String(minutes)]);
  const hours = Math.round(minutes / 60);
  if (hours < 48) return chrome.i18n.getMessage('ageHours', [String(hours)]);
  return chrome.i18n.getMessage('ageDays', [String(Math.round(hours / 24))]);
}
```

- [ ] **Step 3: Write `extension/ui/block.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title data-i18n="blockTitle"></title>
  <link rel="stylesheet" href="block.css">
</head>
<body>
  <main>
    <div class="icon" aria-hidden="true">🛑</div>
    <h1 data-i18n="blockTitle"></h1>
    <p id="intro" hidden data-i18n="moment2Intro"></p>
    <ul id="reasons"></ul>

    <div class="actions">
      <button id="back" class="primary" data-i18n="goBack"></button>
      <a id="real-site" class="button" hidden></a>
    </div>

    <details>
      <summary data-i18n="details"></summary>
      <dl>
        <dt data-i18n="detailsAddress"></dt><dd id="address"></dd>
        <dt data-i18n="detailsCheck"></dt><dd id="checks"></dd>
        <dt data-i18n="detailsCredit"></dt><dd data-i18n="creditText"></dd>
      </dl>
    </details>

    <details id="risk">
      <summary data-i18n="understandRisk"></summary>
      <label><input type="checkbox" id="ack"> <span data-i18n="ackLabel"></span></label>
      <button id="proceed" disabled data-i18n="proceed"></button>
    </details>

    <a id="report" target="_blank" rel="noopener" data-i18n="reportMistake"></a>
  </main>
  <script type="module" src="block.js"></script>
</body>
</html>
```

- [ ] **Step 4: Write `extension/ui/block.js`**

```js
import { evidenceText, localize } from './messages.js';
import { REPO_URL } from '../config.js';

localize();

const params = new URLSearchParams(location.search);
const url = params.get('url') ?? '';
const moment = params.get('moment');
let evidence = [];
try {
  evidence = JSON.parse(params.get('ev') ?? '[]');
} catch {}
const isWeb = /^https?:/i.test(url);

document.getElementById('intro').hidden = moment !== '2';
const reasons = document.getElementById('reasons');
for (const ev of evidence) {
  const li = document.createElement('li');
  li.textContent = evidenceText(ev); // textContent only: evidence params contain page-supplied text
  reasons.append(li);
}
document.getElementById('address').textContent = url;
document.getElementById('checks').textContent = evidence.map((e) => e.code).join(', ');

const official = evidence.find((e) => e.params?.official)?.params.official;
if (official) {
  const link = document.getElementById('real-site');
  link.textContent = chrome.i18n.getMessage('goToSite', [official]);
  link.href = `https://${official}/`;
  link.hidden = false;
}

// Moment 1: the phishing page never loaded, so "back" returns to the previous page.
// Moment 2: the previous page IS the phishing page, so go to a new tab instead.
document.getElementById('back').addEventListener('click', async () => {
  if (moment === '1' && history.length > 1) {
    history.back();
    return;
  }
  const tab = await chrome.tabs.getCurrent();
  await chrome.tabs.update(tab.id, { url: 'chrome://newtab/' });
});

const ack = document.getElementById('ack');
const proceed = document.getElementById('proceed');
ack.addEventListener('change', () => {
  proceed.disabled = !ack.checked || !isWeb;
});
proceed.addEventListener('click', async () => {
  if (!ack.checked || !isWeb) return;
  await chrome.runtime.sendMessage({ type: 'allow', url });
  location.replace(url);
});

let host = '';
try {
  host = new URL(url).hostname;
} catch {}
const report = new URL(`${REPO_URL}/issues/new`);
report.search = new URLSearchParams({
  template: 'false-block.yml',
  title: `False block: ${host}`,
  address: url,
  checks: evidence.map((e) => e.code).join(', '),
}).toString();
document.getElementById('report').href = report.href;
```

- [ ] **Step 5: Write `extension/ui/block.css`**

```css
:root { color-scheme: light dark; --red: #d93025; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #fff4f2; color: #202124; }
@media (prefers-color-scheme: dark) { body { background: #2a1210; color: #f1f1f1; } }
main { max-width: 640px; margin: 10vh auto; padding: 0 24px; }
.icon { font-size: 48px; }
h1 { color: var(--red); font-size: 28px; margin: 8px 0 16px; }
#reasons { padding-left: 20px; font-size: 18px; }
.actions { display: flex; gap: 12px; flex-wrap: wrap; margin: 24px 0; }
button, .button { font: inherit; padding: 10px 18px; border-radius: 8px; border: 1px solid #999; background: transparent; color: inherit; cursor: pointer; text-decoration: none; }
button.primary { background: var(--red); border-color: var(--red); color: #fff; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
details { margin: 12px 0; }
summary { cursor: pointer; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; word-break: break-all; }
dt { font-weight: 600; }
#risk label { display: block; margin: 12px 0; }
#report { display: inline-block; margin-top: 16px; color: inherit; font-size: 14px; }
```

- [ ] **Step 6: Write `extension/ui/popup.html`, `popup.js`, `popup.css`**

`extension/ui/popup.html`:
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <p id="state"></p>
  <button id="undo" hidden data-i18n="popupUndo"></button>
  <footer id="list"></footer>
  <script type="module" src="popup.js"></script>
</body>
</html>
```

`extension/ui/popup.js`:
```js
import { localize, listAgeText } from './messages.js';

localize();

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const status = await chrome.runtime.sendMessage({ type: 'status', url: tab?.url ?? '' });

const stateEl = document.getElementById('state');
stateEl.textContent = chrome.i18n.getMessage({ ok: 'popupOk', allowed: 'popupAllowed', unsupported: 'popupUnsupported' }[status.state]);
stateEl.className = status.state;

if (status.state === 'allowed') {
  const undo = document.getElementById('undo');
  undo.hidden = false;
  undo.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'revoke', url: tab.url });
    await chrome.tabs.reload(tab.id);
    window.close();
  });
}

document.getElementById('list').textContent = status.list
  ? chrome.i18n.getMessage('popupListAge', [listAgeText(status.list.created), status.list.count.toLocaleString()])
  : chrome.i18n.getMessage('popupListMissing');
```

`extension/ui/popup.css`:
```css
:root { color-scheme: light dark; }
body { width: 300px; margin: 14px; font: 14px/1.4 system-ui, sans-serif; }
#state { font-size: 16px; font-weight: 600; margin: 0 0 10px; }
#state.ok { color: #188038; }
#state.allowed { color: #d93025; }
button { font: inherit; padding: 6px 12px; border-radius: 6px; cursor: pointer; }
footer { margin-top: 12px; font-size: 12px; opacity: 0.7; }
```

- [ ] **Step 7: Check it in the browser by hand**

1. Open `brave://extensions` (or `chrome://extensions`), remove the old Phish Detector, then **Load unpacked** → pick the `extension/` folder.
2. Expected: no red **Errors** button on the card.
3. Visit `https://example.com`, click the icon: "No threats found on this site" and the list footer.
4. Visit `https://www.roblox.com.et/` (it's a real phishing site, so use the blocking page only, don't proceed): the block page appears with "roblox.com.et is pretending to be Roblox. Roblox's real site is roblox.com." and a **Go to roblox.com** button.

- [ ] **Step 8: Commit** (only if the user approved committing)

```
git add extension/_locales extension/ui
git commit -m "feat: blocking page, popup and English translations"
```

---

### Task 11: End-to-end scenario suite

**Files:**
- Create: `playwright.config.js`, `test/e2e/server.js`, `test/e2e/fixtures.js`, `test/e2e/scenarios.spec.js`, `test/e2e/pages/profile.html`, `test/e2e/pages/login.html`, `test/e2e/pages/amazon-login.html`, `test/e2e/pages/forms/fake.html`, `test/e2e/pages/other.html`

**Interfaces:**
- Consumes: `assembleRelease` (Task 7); `fingerprintAll`, `normalizeUrl` (Task 6); `globalThis.updateListsNow` and the `listBaseUrl` override (Tasks 8–9); block page element ids `#reasons`, `#real-site`, `#intro`, `#risk`, `#ack`, `#proceed` (Task 10); popup `#list` (Task 10).
- Produces: `npm run test:e2e`.

- [ ] **Step 1: Write `playwright.config.js`**

```js
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 30_000,
  workers: 1,
  webServer: { command: 'node test/e2e/server.js', port: 8765, reuseExistingServer: true },
});
```

- [ ] **Step 2: Write `test/e2e/server.js`**

```js
// Serves the test pages for every hostname (the browser maps all hosts to 127.0.0.1),
// plus two list releases: "good" and "bad" (bad has a corrupted checksum).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { assembleRelease } from '../../build/lists-lib.js';
import { fingerprintAll, normalizeUrl } from '../../extension/engine/fingerprint.js';

const PORT = 8765;
const PAGES = new URL('./pages/', import.meta.url);
const sources = [{ name: 'test fixture', url: 'local', license: 'test' }];

const good = await assembleRelease({
  now: new Date('2026-01-01T00:00:00Z'),
  domains: await fingerprintAll(['listed-phish.test']),
  urls: await fingerprintAll([normalizeUrl(`http://docs.google.com:${PORT}/forms/fake.html`)]),
  popular: await fingerprintAll(['example.com']),
  previous: null,
  sources,
});
const bad = await assembleRelease({
  now: new Date('2026-02-01T00:00:00Z'),
  domains: await fingerprintAll(['only-in-bad.test']),
  urls: await fingerprintAll([]),
  popular: await fingerprintAll(['example.com']),
  previous: null,
  sources,
});
bad.manifest.base.files.domains.sha256 = '0'.repeat(64); // the client must reject this release
const releases = { good, bad };

function send(res, status, type, body) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const list = pathname.match(/^\/lists\/(good|bad)\/(.+)$/);
  if (list) {
    const release = releases[list[1]];
    if (list[2] === 'manifest.json') return send(res, 200, 'application/json', JSON.stringify(release.manifest));
    const file = release.files.find((f) => f.meta.file === list[2]);
    return file ? send(res, 200, 'application/octet-stream', Buffer.from(file.bytes)) : send(res, 404, 'text/plain', 'not found');
  }
  try {
    send(res, 200, 'text/html; charset=utf-8', await readFile(new URL(`.${pathname}`, PAGES)));
  } catch {
    send(res, 404, 'text/plain', 'not found');
  }
}).listen(PORT, () => console.log(`e2e server on http://127.0.0.1:${PORT}`));
```

- [ ] **Step 3: Write the test pages**

`test/e2e/pages/profile.html`:
```html
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Profile</title></head>
<body><h1>Kelcius</h1><p>A profile page with no login form.</p></body></html>
```

`test/e2e/pages/login.html`:
```html
<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>أبشر - تسجيل الدخول</title></head>
<body><h1>تسجيل الدخول</h1>
<form action="/submit" method="post"><input name="user"><input id="password" type="password" name="password"></form>
</body></html>
```

`test/e2e/pages/amazon-login.html`:
```html
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Amazon Sign-In</title></head>
<body><h1>Sign in</h1>
<form action="/ap/signin" method="post"><input name="email"><input id="password" type="password" name="password"></form>
</body></html>
```

`test/e2e/pages/forms/fake.html`:
```html
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Account verification</title></head>
<body><h1>Verify your account</h1><form><input type="password"></form></body></html>
```

`test/e2e/pages/other.html`:
```html
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Other</title></head>
<body><h1>An ordinary page</h1></body></html>
```

- [ ] **Step 4: Write `test/e2e/fixtures.js`**

```js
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

// Asserts the page was redirected to the block page and the blocked page itself never committed.
export async function expectBlocked(page, url) {
  const committed = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) committed.push(frame.url());
  });
  await page.goto(url).catch(() => {}); // the redirect interrupts this navigation
  await page.waitForURL(/\/ui\/block\.html/);
  expect(committed.some((u) => u.startsWith(url))).toBe(false);
}
```

- [ ] **Step 5: Write `test/e2e/scenarios.spec.js`**

```js
import { test, expect, expectBlocked, site, launch, newUserDataDir, useLists } from './fixtures.js';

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
  await page.waitForURL(/\/ui\/block\.html/);
  await expect(page.locator('#intro')).toBeVisible();
  await expect(page.locator('#reasons')).toContainText('Absher');
});

test('a listed page on a trusted host is blocked; other pages there load', async ({ page }) => {
  await expectBlocked(page, site('docs.google.com', 'forms/fake.html'));
  await expect(page.locator('#reasons')).toContainText('list of reported phishing sites');
  await page.goto(site('docs.google.com', 'other.html'));
  await expect(page.locator('h1')).toHaveText('An ordinary page');
});

test('a listed domain is blocked', async ({ page }) => {
  await expectBlocked(page, site('listed-phish.test', 'other.html'));
});

test('an official site is never blocked, even at the password field', async ({ page }) => {
  await page.goto(site('www.amazon.co.uk', 'amazon-login.html'));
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
  await page.waitForURL(/profile\.html/);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Kelcius');
  await context.close();

  context = await launch(dir); // same profile, fresh browser session
  page = await context.newPage();
  await expectBlocked(page, url);
  await context.close();
});

test('a corrupted list update is rejected and the previous list stays', async ({ context, page }) => {
  await useLists(context, 'bad');
  await expectBlocked(page, site('docs.google.com', 'forms/fake.html')); // still the good list
  await page.goto(site('only-in-bad.test', 'other.html'));
  await expect(page.locator('h1')).toHaveText('An ordinary page');
});

test('popup shows the list status', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/ui/popup.html`);
  await expect(page.locator('#list')).toContainText('2 sites');
});
```

- [ ] **Step 6: Install the browser and run the suite**

Run:
```
npx playwright install chromium
npm run test:e2e
```
Expected: `9 passed`.

If `expectBlocked` reports the page committed: check that `service-worker.js` calls `showBlockPage` from `onBeforeNavigate` without awaiting anything slow before the evaluation. `await ready` is quick after the first load.

- [ ] **Step 7: Commit** (only if the user approved committing)

```
git add playwright.config.js test/e2e
git commit -m "test: end-to-end scenarios with the real extension"
```

---

### Task 12: Release-gate measurements

**Files:**
- Create: `build/measure.js`

**Interfaces:**
- Consumes: `fetchTrancoTop`, `fetchText`, `SOURCES` (Task 7); `registrableDomain` (Task 1); `urlEvidence` (Task 3); `decide` (Task 5); `parseUrlList` (Task 7).
- Produces: `npm run measure`, which exits 1 if the gate fails. `MAX_FALSE_BLOCK_RATE = 0.0005`.

- [ ] **Step 1: Write `build/measure.js`**

```js
// Release gate (spec section 5). Exit code 1 means: don't release.
//  1. Tranco top 100k: must produce 0 blocks.
//  2. Tranco ranks 100k–1M: blocks must stay at or below 0.05%; each one is listed for review.
//  3. Rules-only catch rate on listed phishing links (stand-in for "not yet listed"), reported only.
import { fetchTrancoTop, fetchText, SOURCES } from './sources.js';
import { parseUrlList } from './lists-lib.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { urlEvidence } from '../extension/engine/evidence.js';
import { decide } from '../extension/engine/verdict.js';

export const MAX_FALSE_BLOCK_RATE = 0.0005;
const pct = (n, total) => `${((100 * n) / total).toFixed(2)}%`;

const top = await fetchTrancoTop(1_000_000);
const popular = new Set(top.slice(0, 100_000).map(registrableDomain).filter(Boolean));

function verdictFor(href, moment) {
  const reg = registrableDomain(new URL(href).hostname);
  const isPopular = popular.has(reg);
  return decide({ evidence: urlEvidence(href, { popular: isPopular }), popular: isPopular, moment });
}

const blocked = (domains) => domains.filter((d) => verdictFor(`https://${d}/`, 1).action === 'block');
const topBlocks = blocked(top.slice(0, 100_000));
const tail = top.slice(100_000);
const tailBlocks = blocked(tail);
const rate = tailBlocks.length / tail.length;

console.log(`Top 100k: ${topBlocks.length} blocks (must be 0)`);
console.log(`Ranks 100k–1M: ${tailBlocks.length} of ${tail.length} blocked (${pct(tailBlocks.length, tail.length)}, limit ${MAX_FALSE_BLOCK_RATE * 100}%)`);
for (const d of tailBlocks.slice(0, 300)) {
  console.log(`  ${d}  ${verdictFor(`https://${d}/`, 1).evidence.map((e) => `${e.code}:${e.params.brand ?? ''}`).join(' ')}`);
}

const linksSource = SOURCES.find((s) => s.kind === 'urls');
const links = parseUrlList(await fetchText(linksSource.url)).slice(0, 20_000);
const onOpen = links.filter((u) => verdictFor(`http://${u}`, 1).action === 'block').length;
const atField = links.filter((u) => verdictFor(`http://${u}`, 2).action === 'block').length;
console.log(`Rules only, ${links.length} phishing links: ${pct(onOpen, links.length)} blocked on open; ${pct(atField, links.length)} by the time a sensitive field is used (URL signals only, so a lower bound).`);

if (topBlocks.length > 0 || rate > MAX_FALSE_BLOCK_RATE) {
  console.error('Release gate FAILED');
  process.exitCode = 1;
} else {
  console.log('Release gate passed');
}
```

- [ ] **Step 2: Run it**

Run: `npm run measure`
Expected: `Top 100k: 0 blocks (must be 0)`, a ranks 100k–1M line, the rules-only line, and `Release gate passed`.

- [ ] **Step 3: If the gate fails, tune using the printed offenders**

Read each listed domain and its evidence:
- **Mostly `lookalike` on innocent names** (`mobile.x` vs Mobily): raise `TYPO_MIN_LENGTH` in `extension/engine/evidence.js` from `6` to `7`. That stops one-letter typos of 6-letter brands, so in `test/evidence-url.test.js` replace the `gooogle.com` line with `only('https://microsof.com/', 'lookalike', 'hard');` (a 9-letter brand). Then rerun `npm test` and `npm run measure`.
- **One brand word causing most hits** (an ordinary word used as a key): rename that brand's key in its brand file to a more distinctive word, as was done with `paymaya` instead of `maya`, then rerun both commands.
- **`brand-unofficial-domain` on a real company with the same name**: add `countrySites: true` to that brand if it has country sites, or add the real domain to its `domains` after confirming with `npm run check:brands`.
Repeat until the gate passes.

- [ ] **Step 4: Commit** (only if the user approved committing)

```
git add build/measure.js extension/engine
git commit -m "test: release-gate measurements"
```

---

### Task 13: GitHub Actions workflows

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/lists.yml`, `.github/workflows/psl.yml`

**Interfaces:**
- Consumes: `npm test`, `npm run test:e2e` (Tasks 1–11); `build/build-lists.js` (Task 7); `build/update-psl.js` (Task 1).
- Produces: lists published at `https://<owner>.github.io/<repo>/lists/`, matching `LIST_BASE_URL` in `extension/config.js`.

- [ ] **Step 1: Write `.github/workflows/ci.yml`**

```yaml
name: CI
on:
  push:
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test
      - run: npx playwright install --with-deps chromium
      - run: npm run test:e2e
```

- [ ] **Step 2: Write `.github/workflows/lists.yml`**

```yaml
name: Build phishing lists
on:
  schedule:
    - cron: '0 */3 * * *'
  workflow_dispatch:
permissions:
  contents: write
  pages: write
  id-token: write
concurrency:
  group: lists
  cancel-in-progress: false
jobs:
  build:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deploy.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      # Fails (and publishes nothing) if a source is down or a gate trips: the old list stays live.
      - name: Build lists
        run: node build/build-lists.js --out site/lists --previous "https://${{ github.repository_owner }}.github.io/${{ github.event.repository.name }}/lists/"
      - uses: actions/upload-pages-artifact@v3
        with:
          path: site
      - id: deploy
        uses: actions/deploy-pages@v4
      # GitHub pauses scheduled workflows after 60 days without repo activity.
      - name: Keep the schedule alive
        run: |
          last=$(git log -1 --format=%ct)
          if [ $(( $(date +%s) - last )) -gt $(( 45 * 86400 )) ]; then
            date -u > .github/heartbeat
            git config user.name "github-actions[bot]"
            git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
            git add .github/heartbeat
            git commit -m "chore: heartbeat to keep the list schedule running"
            git push
          fi
```

- [ ] **Step 3: Write `.github/workflows/psl.yml`**

```yaml
name: Update Public Suffix List
on:
  schedule:
    - cron: '0 4 * * 1'
  workflow_dispatch:
permissions:
  contents: write
jobs:
  update:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: node build/update-psl.js
      - run: npm ci && npm test
      - name: Commit if changed
        run: |
          if ! git diff --quiet extension/engine/psl-data.js; then
            git config user.name "github-actions[bot]"
            git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
            git add extension/engine/psl-data.js
            git commit -m "chore: update Public Suffix List"
            git push
          fi
```

- [ ] **Step 4: Validate the YAML locally**

Run: `node -e "for (const f of ['ci','lists','psl']) { const t = require('fs').readFileSync('.github/workflows/'+f+'.yml','utf8'); if (/\t/.test(t)) throw new Error(f+' has tabs'); console.log(f, 'ok', t.split('\n').length, 'lines'); }"`
Expected: three `ok` lines. Full validation happens on the first push. Repo setup the user does once on GitHub: **Settings → Pages → Source: GitHub Actions**.

- [ ] **Step 5: Commit** (only if the user approved committing)

```
git add .github/workflows
git commit -m "ci: tests, scheduled list builds, weekly suffix list updates"
```

---

### Task 14: Open-source files and README

**Files:**
- Create: `LICENSE`, `NOTICE`, `CONTRIBUTING.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/false-block.yml`
- Rewrite: `README.md`

**Interfaces:**
- Consumes: issue-form field ids `address` and `checks` (prefilled by `ui/block.js`, Task 10); `npm run measure` output (Task 12).
- Produces: release-ready repository docs.

- [ ] **Step 1: Check Phishing Army's upstream terms**

Open `https://phishing.army/sources/` (linked from `https://phishing.army/license/`). For each upstream source, open its terms and note: redistribution allowed? commercial restrictions? Record the result as one line per source under "Phishing Army upstream sources" in `NOTICE` (Step 3). If any source forbids redistribution, set `enabled: false` on the Phishing Army entry in `build/sources.js` and remove it from `creditText` in `extension/_locales/en/messages.json`.

- [ ] **Step 2: Write `LICENSE`**

```
MIT License

Copyright (c) 2026 Phish Detector contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- [ ] **Step 3: Write `NOTICE`**

```
Phish Detector includes or uses data from the following projects.

Phishing.Database — https://github.com/mitchellkrogza/Phishing.Database
  MIT License. Active phishing domains and links, redistributed as fingerprints.

Phishing Army — https://phishing.army/
  "Phishing Army does not impose an additional restriction on access to or use of
  its generated feeds" (https://phishing.army/license/).
  Phishing Army upstream sources (checked <date of Step 1>):
    <one line per source from Step 1: name — terms — redistribution allowed yes/no>

Tranco — https://tranco-list.eu/
  Research ranking of popular sites, used for the top-100k false-block safeguard.
  Le Pochat et al., "Tranco: A Research-Oriented Top Sites Ranking Hardened Against
  Manipulation", NDSS 2019.

Public Suffix List — https://publicsuffix.org/
  Mozilla Public License 2.0. Bundled as extension/engine/psl-data.js.

Not used: OpenPhish (terms allow personal use only) and PhishTank (download links embed a
per-account API key).
```

Fill the two angle-bracket lines with the actual results from Step 1. They are the record of that check, not optional text.

- [ ] **Step 4: Write `CONTRIBUTING.md`**

````markdown
# Contributing

Thanks for helping. Everything runs on Node 22+, with no other installs except Playwright for browser tests.

```
npm install
npm test            # unit tests
npm run test:e2e    # browser scenarios (first time: npx playwright install chromium)
npm run measure     # release gate: false blocks on real sites
```

## Add or fix a brand

Brands live in `extension/engine/brands/` (one file per region). The entry format and rules are in
[extension/engine/brands/README.md](extension/engine/brands/README.md). After editing:

```
npm run check:brands
npm test
npm run measure
```

A brand change must keep `npm run measure` passing (0 blocks in the top 100k, ≤0.05% in ranks 100k–1M).

## Add a country

Follow "Adding a country" in `extension/engine/brands/README.md`.

## Add a translation

1. Copy `extension/_locales/en/messages.json` to `extension/_locales/<code>/messages.json`
   (`<code>` is a Chrome locale code such as `ar`, `fil`, `es`).
2. Translate every `message` value. Keep `$PLACEHOLDERS$` as they are.
3. Load the extension with your browser set to that language and check the block page and popup.

## Report a false block

Use "Report a mistake" on the block page, or open a "False block" issue.
````

- [ ] **Step 5: Write `SECURITY.md`**

```markdown
# Security policy

Please report vulnerabilities privately through GitHub: **Security → Report a vulnerability** on this
repository. Don't open a public issue for security problems.

In scope: ways to bypass blocking for a site the extension should block, ways for a web page to
influence the extension (for example, marking itself as allowed), and problems in the list build or
update path (tampered or corrupted lists being accepted).

A site that should have been blocked but wasn't is usually a detection gap, not a vulnerability:
please open a normal issue for those.
```

- [ ] **Step 6: Write `.github/ISSUE_TEMPLATE/false-block.yml`**

```yaml
name: False block
description: The extension blocked a site that is safe
title: "False block: "
labels: ["false block"]
body:
  - type: input
    id: address
    attributes:
      label: Blocked address
      description: Filled in automatically from the block page. Remove anything private (tokens, IDs) before submitting.
    validations:
      required: true
  - type: input
    id: checks
    attributes:
      label: Checks that fired
  - type: textarea
    id: why
    attributes:
      label: Why it's safe
      description: For example, "this is my bank's real site; it's listed on their official page".
    validations:
      required: true
```

- [ ] **Step 7: Rewrite `README.md`**

````markdown
# Phish Detector

An open-source browser extension that **blocks phishing sites** and tells you why in plain words.
No scores, no jargon: a site is either blocked or left alone.

## How it decides

It blocks at two moments:

1. **When a page opens**, on hard evidence:
   - the site or link is on a list of reported phishing sites
   - the address imitates a brand (`paypa1.com`, `rnicrosoft.com`)
   - a brand's exact name on a domain it doesn't use (`roblox.com.et`)
   - a brand name used as a subdomain of an unrelated site (`paypal.com.secure-login.xyz`)
2. **When you click into a password, card, OTP or PIN field** on a less-known site that shows a
   warning sign: a brand's name plus extra words (`paypal-login.com`), a brand named on the page,
   a form that sends your data to another site, a fake "gov" address, a bare IP address, or
   look-alike characters.

Popular sites (the Tranco top 100,000) are never blocked by the brand rules, only by a phishing-list
match. If you're sure a blocked site is safe, you can tick "I understand the risk" and proceed. That's
remembered until you close the browser.

## Privacy

Everything is checked on your device. The extension downloads public phishing lists every 3 hours and
never sends the pages you visit anywhere.

## Install (developer mode)

1. Download or clone this repository
2. Open `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`)
3. Turn on **Developer mode** and click **Load unpacked**
4. Choose the `extension` folder

## Phishing lists

A GitHub Actions job rebuilds the lists every 3 hours from
[Phishing.Database](https://github.com/mitchellkrogza/Phishing.Database) and
[Phishing Army](https://phishing.army/), removes entries for popular and official sites, and
publishes compact fingerprint files on this repository's GitHub Pages. It refuses to publish if a
source fails, if the list size swings wildly, or if any top-1,000 site would be blocked. Credits and
terms are in [NOTICE](NOTICE).

## Brands covered

About 80 brands with every official domain each uses: global brands most often impersonated, plus
Saudi Arabia (Absher, banks, telecom, delivery) and the Philippines (GCash, Maya, banks, government
agencies). See [extension/engine/brands/](extension/engine/brands/).

## Measured results

<paste the three result lines printed by `npm run measure`, with the date>

## Known limitations

- Phishing on a trusted site (a fake form on `docs.google.com`) is only caught once it's on a list.
- Forms inside iframes aren't watched for moment 2.
- The very first request to a blocked site may reach its server before the block page appears; the
  page itself never shows.
- Brand rules only know the brands in the lists; other brands rely on the phishing lists and the
  moment-2 signals.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
````

Then run `npm run measure` and replace the angle-bracket line under "Measured results" with its three result lines and today's date.

- [ ] **Step 8: Final full check**

Run:
```
npm test
npm run test:e2e
npm run measure
```
Expected: all unit tests pass, `9 passed`, `Release gate passed`.

- [ ] **Step 9: Commit** (only if the user approved committing)

```
git add LICENSE NOTICE CONTRIBUTING.md SECURITY.md .github/ISSUE_TEMPLATE README.md build/sources.js extension/_locales
git commit -m "docs: open-source release files and README"
```
