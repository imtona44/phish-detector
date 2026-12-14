# Phish Detector

A Chrome extension (Manifest V3) that flags pages that look like phishing **and explains why**.

## Install (developer mode)

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder
4. Reload any tabs that were already open

Click the toolbar icon on any page to see its score and the reasons behind it. A `!` badge means the page scored 40 or more.

## How it works

| File | Job |
|---|---|
| `brands/` | The brands phishers copy most, one file per region, with each brand's official domains |
| `checks.js` | URL-only checks (no DOM), so they also run in Node tests |
| `content.js` | Runs in each page: URL checks + password-form checks, builds the report |
| `service-worker.js` | Sets the toolbar badge |
| `popup.html/.js` | Shows the verdict and reasons |

### Checks and points

| Check | Points |
|---|---|
| Domain looks like a brand (`paypa1`, `rnicrosoft`, `steamcommunlty`, one-letter typos) | 40 |
| Exact brand name on a domain the brand doesn't use, for brands without country sites (`roblox.com.et`) | 40 |
| Password form sends data to a different domain (not the same brand's) | 40 |
| Brand name plus extra words (`paypal-login.com`, `absher-sa.com`) | 35 |
| Brand name in the subdomain (`paypal.com.secure-login.xyz`, `paypal-login.github.io`) | 35 |
| Raw IP address instead of a domain | 30 |
| "gov" in the address but not a government domain (`absher-gov.com`) | 30 |
| Punycode domain (`xn--…`) | 30 |
| `@` in the URL hiding the real host | 30 |
| Password asked over plain http | 25 |
| Page title names a brand, on a login page that isn't that brand's | 25 |
| Exact brand name on an unlisted ending, for brands with country sites or short names other companies share (`amazon.nl`, `bdo.com`) | 15 |
| More than 4 domain levels | 10 |

Score is capped at 100. **0–39** looks OK, **40–69** suspicious, **70+** likely phishing.

## The brand list

`brands/` holds about 80 brands with every domain each one officially uses. Microsoft alone signs people in on `microsoft.com`, `microsoftonline.com`, `live.com` and `outlook.com`, so checking for one domain per brand would flag real login pages.

| File | Covers |
|---|---|
| `brands/global.js` | Global brands: email and cloud, social, shopping, gaming, delivery, banks, crypto |
| `brands/sa.js` | Saudi Arabia: Absher and other government services, banks, telecom, delivery |
| `brands/ph.js` | Philippines: GCash, Maya, banks, SSS / PhilHealth / BIR and other agencies, Shopee, Lazada |

All regions are always on: checking ~80 brands is instant, and scams follow people abroad. Page-title
matching also understands Arabic names (أبشر). See [brands/README.md](brands/README.md) for the
entry format and how to add a country.

**Why these brands:** phishing doesn't copy random popular sites. It goes after a small set of
brands: email and cloud logins, banks and payments, delivery, social media, gaming, crypto, and in each
country the government services and e-wallets everyone uses. The global list follows the brands that
OpenPhish, PhishTank and yearly security-vendor reports show being impersonated most.

**Country sites:** some brands run local sites (`amazon.nl`, `apple.com.cn`), others never do. Each brand says
which, because the same pattern means opposite things: `amazon.nl` is real, `roblox.com.et` is a known scam.

**Why not the top million sites:** comparing every domain against a million names would flag almost
any new site as a one-letter typo of *something*, and would be slow on every page load.

**Free hosting is neutral:** `github.io`, `pages.dev`, `web.app` and similar belong to big companies, but anyone
can host a page there. They're neither trusted nor flagged; only the part the user chose
(`paypal-login`.github.io) is checked.

**Checking the list:** every official domain is checked against the [Tranco](https://tranco-list.eu)
top-1M ranking, a research list of the most popular sites. Domains not in it get a DNS lookup, and
a domain that doesn't exist is reported as a likely typo. (This proves a domain is real and popular,
not who owns it.)

```
node scripts/check-brands.js
```

## Measured false positives

Running the Tranco top 10,000 real sites through the URL checks flags **8 (0.08%)**, down from 40 before
brands' secondary domains (`facebook.net`, `adobe.io`) and country-site flags were added. Of the 8, two look
like real typosquats (`strip2.co`, `googll.store`); the rest are innocent names one letter from a brand
(`mobile.de` vs Mobily, `twister.porn` vs Twitter) or shared names (`telegram.com`, a newspaper).

## Testing

Unit tests for the URL checks (Node 18+, no installs):

```
node --test
```

Test pages for the in-page checks:

```
python -m http.server 8000
```

Run that from this folder, then open `http://localhost:8000/test-pages/fake-login.html` (should be **Suspicious**: the form posts to another domain, and the title says PayPal) and `http://localhost:8000/test-pages/safe-login.html` (should be **Looks OK**).

## Known limitations

- `baseDomain` handles common country suffixes (`co.uk`, `com.au`) with a shortcut, not the full Public Suffix List, so rarer suffixes are misread.
- One-letter-typo matching has false positives (`mobile.de` → "Mobily"). It only runs on words of 6+ letters, so short brands (`gcash`, `apple`) only catch character swaps like `gca5h`.
- Brand words inside other domains are flagged even when innocent (`apple-pie-recipes.com`).
- Everything on an official domain is trusted, including user-made pages there: a phishing form on `docs.google.com` or `forms.office.com` isn't flagged.
- Forms added after the page loads (common in single-page apps) aren't checked.
- The brand lists are hand-picked and need occasional updates.
- Heuristics only: no threat-feed lookups yet.

## Roadmap

- [ ] Full Public Suffix List for domain parsing
- [ ] More countries (each is one file in `brands/`)
- [ ] Detection rate against live phishing URLs (OpenPhish feed)
- [ ] Re-check when forms appear (`MutationObserver`)
- [ ] Threat-feed lookups (Google Safe Browsing, PhishTank, OpenPhish)
- [ ] Allowlist + "report false positive" button
- [ ] Warning page before high-risk sites load
- [ ] Firefox port
