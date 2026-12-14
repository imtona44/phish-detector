# Phish Detector

An open-source browser extension that **blocks phishing sites** and tells you why in plain words.
No scores, no jargon: a site is either blocked or left alone.

## How it decides

It blocks at two moments:

1. **When a page opens**, on hard evidence (the final address after redirects, such as shortened
   links, is checked too):
   - the site or link is on a list of reported phishing sites
   - the address imitates a brand (`paypa1.com`, `rnicrosoft.com`)
   - a brand's exact name on a domain it doesn't use (`roblox.com.et`)
   - a brand name used as a subdomain of an unrelated site (`paypal.com.secure-login.xyz`)
2. **When you click into a password, card, OTP or PIN field** on a less-known site that shows a
   warning sign: a brand's name plus extra words (`paypal-login.com`), a brand named on the page,
   a form that sends your data to another site, a fake "gov" address, a bare IP address, or
   look-alike characters.

Popular sites (the Tranco top 100,000) are never blocked by the brand rules, only by a phishing-list
match. The block page's main button, "Leave this site", takes you to a new-tab page. If you're sure a blocked site
is safe, you can tick "I understand the risk" and choose "Proceed anyway". If the page was blocked only
because that exact page is on a phishing list, only that page is allowed; for other blocks the whole
site is allowed. Either way it's remembered until you close the browser.

## Privacy

Everything is checked on your device. The extension downloads public phishing lists every 3 hours and
never sends the pages you visit anywhere.

## Install (developer mode)

1. Download or clone this repository
2. Open `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`)
3. Turn on **Developer mode** and click **Load unpacked**
4. Choose the `extension` folder

## Phishing lists

A GitHub Actions job rebuilds the list every 3 hours from
[Phishing.Database](https://github.com/mitchellkrogza/Phishing.Database), removes entries for popular
and official sites, and publishes compact fingerprint files on this repository's GitHub Pages. It
refuses to publish if a source fails, if the list size swings wildly, or if any top-1,000 site would
be blocked. [Phishing Army](https://phishing.army/) is evaluated but switched off, because several of
its upstream sources don't allow redistribution. Credits and terms are in [NOTICE](NOTICE).

## Brands covered

About 80 brands with every official domain each uses: global brands most often impersonated, plus
Saudi Arabia (Absher, banks, telecom, delivery) and the Philippines (GCash, Maya, banks, government
agencies). See [extension/engine/brands/](extension/engine/brands/); the entry format, including the
optional flags (`countrySites`, `typos`, `unrelated`, `excludeWords`, `caseSensitiveName`), is documented there.

## Measured results

Release-gate run on 2026-12-15 (`npm run measure`):

- Top 100k sites: 0 blocks (must be 0).
- Ranks 100k–1M, on open: 246 of 900,000 blocked (0.027%, limit 0.05%).
- Ranks 100k–1M, at a sensitive field (URL signals only): 1,027 of 900,000 blocked (0.114%, limit 0.10%;
  not yet within the limit).
- Rules only, 20,000 phishing links: 2.05% blocked on open; 33.11% by the time a sensitive field is
  used (URL signals only, so a lower bound).

The phishing lists, not the rules, are the main way known phishing gets caught. The rules cover brand
impersonation before a site gets listed.

## Known limitations

- Phishing on any popular site that hosts user content (Google Docs/Forms, SharePoint, cloud storage,
  IPFS gateways) is only caught once a page is on the phishing list.
- Forms inside iframes aren't watched for moment 2.
- Local files and email-attachment pages (`file:`, `blob:`) aren't checked yet.
- A blocked page may show for a split second before the warning replaces it. A page opened in the very
  first moments after the extension is installed or started may not be checked yet.
- Brand rules only know the brands in the lists; other brands rely on the phishing lists and the
  moment-2 signals.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
