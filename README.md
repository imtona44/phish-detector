<img src="extension/icons/logo.svg" alt="" width="96">

# Phish Detector

An open-source browser extension that **blocks phishing sites** and tells you why in plain words.
No scores, no jargon: a site is either blocked or left alone.

https://github.com/user-attachments/assets/11185985-d743-4c2b-bb0a-5cffdf98de2c

## How it decides

It blocks at two moments:

1. **When a page opens**, on hard evidence (the final address after redirects, such as shortened
   links, is checked too):
   - the site or link is on a list of reported phishing sites
   - the address imitates a brand (`paypa1.com`, `rnicrosoft.com`)
   - a brand's exact name on a domain it doesn't use (`roblox.com.et`)
   - a brand's address copied in front of another one (`paypal.com.secure-login.xyz`), or a brand's
     name on a free website builder (`paypal-login.weebly.com`)
2. **When you click into a password, card, OTP or PIN field** on a less-known site that shows a
   warning sign: a brand's name plus extra words (`paypal-login.com`), a brand named on the page,
   a form that sends your data to another site, a fake "gov" address, a bare IP address, or
   look-alike characters.

Popular sites (the Tranco top 100,000) are never blocked by the brand rules, only by a phishing-list
match. A page can't argue with the warning: if it tries to cancel the block page, the extension keeps
going, and in the end closes the tab. The block page's main button, "Leave this site", takes you to a new-tab page. If you're sure a blocked site
is safe, you can tick "I understand the risk" and choose "Proceed anyway". If the page was blocked only
because that exact page is on a phishing list, only that page is allowed; for other blocks the whole
site is allowed. Either way it's remembered until you close the browser.

## Privacy

Everything is checked on your device. The extension downloads public phishing lists every 3 hours and
never sends the pages you visit anywhere.

## Install (developer mode)

1. Download the `phish-detector` zip from the [latest release](https://github.com/imtona44/phish-detector/releases/latest) and unzip it somewhere it can stay
2. Open `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`)
3. Turn on **Developer mode** and click **Load unpacked**
4. Choose the unzipped `phish-detector` folder (the one with `manifest.json` in it)

The phishing list downloads by itself within a minute and stays up to date. The extension itself doesn't:
to update it, download the newer release and replace the folder. Working from a clone? Load the `extension` folder.

## Phishing lists

A GitHub Actions job rebuilds the list every 3 hours from three sources that allow it:

- [CERT Polska's warning list](https://cert.pl/lista-ostrzezen/): checked by analysts, hundreds of new sites a day
- [PhishDestroy](https://github.com/phishdestroy/destroylist) (primary list)
- [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database)

It removes entries that would block a popular or official site, and publishes compact fingerprint files on
this repository's GitHub Pages. Only analyst-verified entries may block a site that is among the top 1M.
If a source is down, its published entries stay for two weeks while the others keep updating. If a source
silently stops changing for a week, the job fails so somebody notices. Nothing is published if the size
swings wildly or a top-1,000 site would be blocked. Credits and terms are in [NOTICE](NOTICE). This project
isn't affiliated with or endorsed by any of these sources.

## Brands covered

About 80 brands with every official domain each uses: global brands most often impersonated, plus
Saudi Arabia (Absher, banks, telecom, delivery) and the Philippines (GCash, Maya, banks, government
agencies). See [extension/engine/brands/](extension/engine/brands/); the entry format, including the
optional flags (`countrySites`, `typos`, `unrelated`, `excludeWords`, `caseSensitiveName`), is documented there.

## Measured results

All from 2026-12-21, on the released code.

**Phishing** (`npm run test:real`, real browser, real list; the pages are answered locally, so no phishing site
is contacted):

| Test | Blocked |
|---|---|
| Random addresses from the published list (50 from each source file) | 200 of 200 |
| Impersonation addresses, by the rules alone | 15 of 15 |
| Time from opening to the warning | 32 ms median, 36 ms slowest |

The first row shows that blocking works, not how much phishing exists outside the list; see the limitations.
Without the lists, the rules alone would stop about 1% of reported phishing links on open and 22% by the time a
password field is used (20,222 links, address only).

**Real sites:**

| Test | Wrongly blocked |
|---|---|
| Live login pages, banks, shops and government sites (54 of 59 loaded; the others by address only) | 0 of 59 |
| Top 100,000 sites, by the rules | 0 |
| Ranks 100,000 to 1 million, on open | 231 of 900,000 (0.026%), many of them real typosquats |
| The same, at a password field | 559 of 899,557 (0.062%) |

## Known limitations

- **Brand-new phishing sites are mostly missed until someone reports them.** The list is what catches most
  phishing. In a check on 2026-12-21, none of 22 sites that CERT Polska had reported in the previous hour were
  caught, because they weren't in our list yet; after an update, all are. The rules only help early when a
  site imitates one of the brands we know. "No warning signs found" never means a site is safe.
- Phishing on a popular site that hosts user content (Google Docs/Forms, SharePoint, cloud storage) is only
  caught once that page is on the list.
- Forms inside iframes aren't watched. Local files (`file:`) aren't checked yet.
- A blocked page may show for a split second before the warning replaces it. A page that loads while the
  browser is still starting is checked as soon as the extension is running, usually within a third of a second.
- Small sites that sell something for a brand ("Google Ads agency - client login") can be stopped at the
  password field. "I understand the risk" lets you continue, and "Report a mistake" tells us.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## Support

Phish Detector is free. If it saved you from a bad link, you can buy me a coffee.

<a href="https://www.buymeacoffee.com/imtona"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>

## License

MIT. See [LICENSE](LICENSE).
