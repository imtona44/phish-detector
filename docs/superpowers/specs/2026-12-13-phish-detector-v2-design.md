# Phish Detector v2: verdicts, blocking, and known-phishing lists

Status: approved in brainstorming on 2026-12-13, awaiting written-spec review.

## Goal

A phishing detector that stands up to its purpose: when it blocks, it is right, and it covers the
moments where phishing does damage. Users see a verdict and a plain-language reason, never a score.

Replaces v1's additive score (sum of weak hints shown as "N/100"), which was hard to understand and
could let real phishing through (e.g. `roblox.com.et` scored 15).

## Out of scope (separate projects, after this one)

Logo and identity, promotional motion graphic, Chrome Web Store listing, Firefox port, mobile.

## Decisions

| Topic | Decision |
|---|---|
| Verdict levels | Two: **block** or **nothing**. No caution tier. |
| When to block | Two moments: (1) when the page opens, on hard evidence; (2) when a sensitive field is focused, on risk evidence. |
| Known-phishing lists | Yes: Phishing.Database (Phishing Army was evaluated and disabled, see Attribution and terms), processed centrally, downloaded to the device, checked locally. |
| List delivery | Approach 1: a scheduled GitHub Actions job builds one compact, filtered list published on GitHub Pages. |
| Proceed past a block | Requires ticking an acknowledgement; remembered **until the browser closes**. |
| Language | English at launch; every user-facing string in `_locales/` so contributors can translate. |
| Regional brands | Saudi Arabia and Philippines lists stay as coverage for anyone who meets those sites; not the product's angle. |
| Adult sites | No adult brands in the protected brand lists. Adult domains stay in the popular list (the false-block safeguard). |
| License | MIT for code. |

## 1. Verdict rules

Every check produces **evidence** of one of two kinds. Evidence is never summed.

### Hard evidence: block when the page opens (moment 1)

- The domain, or the exact URL, is in the **known-phishing list**.
- **Lookalike domain**: the registrable name equals a brand word after homoglyph normalization
  (`paypa1`, `rnicrosoft`, `gca5h`), or is one edit away from a brand word of 6+ letters (`steamcommunlty`).
- **Exact brand name on an unofficial domain**, for brands without `countrySites` (`roblox.com.et`).
- **Brand word in the subdomain** of an unrelated registrable domain (`paypal.com.secure-login.xyz`).
  On shared hosting (`github.io`, `pages.dev`, …) the user-chosen label counts as the subdomain
  (`paypal-login.github.io`).

### Risk evidence: block only at a sensitive field (moment 2)

Moment 2 applies only on sites **outside the Tranco top 100k** that show at least one of:

- Brand word plus extra words in the registrable name (`paypal-login.com`, `absher-sa.com`).
- Page title or visible heading names a brand (name or alias, Unicode word boundaries) and the site
  isn't that brand's.
- A form containing the sensitive field submits to a different registrable domain (not the same brand's).
- `gov` as a word in the address outside a real government suffix.
- Raw IP address host. Punycode (`xn--`) host.
- Exact brand name on an unofficial domain for brands **with** `countrySites`, or with keys under 5 letters
  (`amazon.nl`, `bdo.com`).

**Sensitive field**: `input[type=password]`; `autocomplete` of `cc-number`, `cc-csc`, `one-time-code`;
inputs whose `name`, `id` or label match card/CVV/OTP/MPIN/PIN patterns.

### Safeguards

- A registrable domain in the **Tranco top 100k** is never blocked by brand rules (hard or risk);
  only a known-phishing list match can block it.
- Official brand domains and their subdomains are never blocked by brand rules.
- Popular sites are never subject to moment 2.

## 2. Architecture

```
engine/            pure logic, no browser APIs, unit-tested in Node
  brands/          global.js, sa.js, ph.js (existing format, see brands/README.md)
  domain.js        registrable domain via the Public Suffix List
  evidence.js      URL evidence + page-fact evidence → [{ code, kind: 'hard'|'risk', params }]
  verdict.js       decide({ evidence, popular, listHit, moment }) → 'block' | 'allow'
  fingerprint.js   normalize + 8-byte SHA-256 fingerprint + sorted-array lookup
extension/
  service-worker.js  holds lists; moment 1 on navigation; answers moment 2; list updates
  content.js         extracts page facts; watches focus on sensitive fields
  block.html/.js     blocking page
  popup.html/.js     status popup
  _locales/en/messages.json
build/               list pipeline run by GitHub Actions
```

### Data flow

All evaluation happens in the service worker, which loads `engine/` as ES modules (`"type": "module"`).
The content script is a thin, dependency-free fact extractor, so it needs no bundler.

- **List lookup** checks the exact URL, then every hostname from the full host down to the registrable
  domain (`a.b.evil.com`, `b.evil.com`, `evil.com`), since lists hold entries at any of those levels.
- **Moment 1**: `webNavigation.onBeforeNavigate` (main frame) → URL evidence + list lookup + popularity →
  `verdict.js`. On block, `tabs.update` sends the tab to `block.html?…` before the page loads.
  (`onBeforeNavigate` can't cancel a request, so the page may render briefly before the block page replaces
  it (accepted by the user); the end-to-end suite asserts the block page appears within 2 s.) Moment 1 also
  runs on the committed/final URL, so redirect targets (shortened links) are checked.
- **Moment 2**: content script sends page facts once after load. On first `focus` of a sensitive field it
  asks the service worker; on block the tab goes to `block.html` (nothing has been typed yet).
- **Proceed**: allowed hosts are stored in `chrome.storage.session` (cleared on browser close). A block caused
  only by that exact URL being on a phishing list allows just that page; other blocks allow the whole site.
- **List updates**: `chrome.alarms` every 3 hours → conditional fetch of `manifest.json` (ETag) →
  download changed files → verify SHA-256 against the manifest → atomically replace in IndexedDB.
  Lists are reloaded from IndexedDB when the service worker wakes.

### Storage format

Each domain or normalized URL is stored as the first 8 bytes of its SHA-256, sorted, in a
`BigUint64Array`; lookup is binary search. ~500k entries ≈ 4 MB. Collision risk per lookup is about
entries / 2^64, effectively zero.

URL normalization: lowercase scheme and host, strip `www.`, drop fragment, default port and trailing
slash. Query strings are kept.

### Failure behaviour

- List download fails or checksum mismatch: keep the previous list; rules keep working.
- No list ever downloaded (first run offline): rules only; the popup says the list isn't loaded yet.
- Page can't be scripted (browser pages, Web Store): moment 1 still runs; popup says "can't check this page".

### Permissions

`storage`, `alarms`, `webNavigation`, host access `<all_urls>` (content script, navigation checks)
and the GitHub Pages origin for list downloads.

## 3. User interface

### Blocking page

- Heading: "This is likely a phishing site".
- One plain-language sentence per evidence code, from `_locales`, e.g.
  "roblox.com.et is pretending to be Roblox. Roblox's real site is roblox.com." /
  "This site is on a list of reported phishing sites." /
  "You were about to enter a password on a site that looks suspicious: it uses PayPal's name but isn't PayPal."
- Buttons: **Leave this site** (primary; takes you to a new-tab page); **Go to <brand's real site>** when a brand is impersonated.
- **Details** (collapsed): full address, which check fired, list source credit.
- **I understand the risk** (collapsed): checkbox "I understand this site may steal my passwords or money";
  **Proceed anyway** is disabled until ticked.
- **Report a mistake**: opens a pre-filled GitHub issue; the user reviews and submits it themselves.

### Popup

Opening the popup runs a real check of the tab's address: the list lookup plus every URL signal, judged as
strictly as at a sensitive field (moment 2), but without the page's own content (title, headings, forms).
One of: "No warning signs found" / "Warning signs on this site:" + one line per evidence (the block-page
sentences) / "You allowed this site until the browser closes" + **Undo** / "This page can't be checked"
(also shown if the check fails). The wording never claims a site is safe: only that no warning sign was found.
Footer: "Phishing list updated <age> · <count> sites", where the age is when the source content last
changed (`sourcesUpdated`), or "Phishing list not downloaded yet. Built-in checks are active." No score anywhere.

### Badge

None normally. Red `!` while on a site the user allowed past a block.

## 4. List build pipeline

GitHub Actions, cron every 3 hours:

1. Download Phishing.Database (domains and full URLs), Tranco top 100k, and the Public
   Suffix List (weekly).
2. Normalize (as above).
3. Filter: drop domain entries whose registrable domain is in the Tranco top 100k or is an official brand
   domain, and URL entries without a path or query (a homepage) on those sites. Keep full-URL entries with a
   path, so a single listed page on a popular host still blocks.
4. Pack into `domains.bin`, `urls.bin`, `popular.bin` and `manifest.json` (version, date, counts,
   SHA-256 per file, source credits).
5. Publish to GitHub Pages.

**Publish gates** (on failure the previous list stays live):
- any source fails to download;
- entry count shrinks below 50% or grows above 300% of the previous build;
- any Tranco top-1,000 domain or official brand domain would be blocked, by the domain list or by a
  homepage entry on the URL list;
- no source's content (SHA-256 of the download) has changed for 7 days;
- Tranco returns fewer than 90,000 registrable domains, or the previous release is missing (a 404 is
  accepted only when the workflow is run by hand with `first_publish`).

**Size**: target under ~2 MB per update download, measured by the build. If exceeded, switch to the sources'
active-only lists or publish daily diffs.

**Upkeep**: GitHub pauses scheduled workflows after 60 days without repo activity; the job commits a
heartbeat. The popup shows list age, so staleness is visible.

**Attribution and terms**: `NOTICE` credits Phishing.Database (MIT), Tranco and the Public
Suffix List (MPL 2.0). Phishing Army's upstream sources were checked on 2026-12-14: several (OpenPhish,
urlscan.io, StalkPhish, PhishStats) forbid redistribution, so Phishing Army is disabled and not credited in the extension. OpenPhish (personal use only) and PhishTank (shared API key) are not used.

## 5. Testing and release gate

| Test | Pass condition |
|---|---|
| Unit (Node) | Every evidence rule, PSL parsing, fingerprint lookup, verdict matrix (hard/risk × popular/unknown × moment 1/2). |
| Scenarios (Playwright, real extension) | `roblox.com.et` blocked on open; `paypa1.com` blocked; `absher-gov.com` loads and is blocked on password-field focus; listed `docs.google.com/forms/…` URL blocked while other Google pages load; `amazon.co.uk` never blocked; Proceed allows until restart; corrupted list download rejected with old list kept. |
| Top 100k | 0 blocks. |
| Tranco ranks 100k–1M | Blocks counted, listed and reviewed; must stay at or below 0.05%. |
| Tranco ranks 100k–1M at a sensitive field | Moment 2 with URL signals only: blocks counted and listed by check; must stay at or below 0.10%. |
| Zero-hour | Fresh phishing URLs not yet in any list, rules only: catch rate reported in the README; tracked, not gated. |

Fake domains reach local test pages through Chromium's `--host-resolver-rules` launch flag
(no hosts-file edits). Unit and Playwright tests run on every push in GitHub Actions.

## Open-source files

`LICENSE` (MIT), `NOTICE`, `CONTRIBUTING.md` (adding brands, a country, a translation),
`SECURITY.md`, a "false block" issue template, README with measured results.
