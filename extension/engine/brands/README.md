# Brand lists

One file per region. All regions are always on: checking ~100 brands is instant, and phishing
targets people abroad too (an Absher scam reaches Saudi residents wherever they are).

## Entry format

```js
gcash: {                    // key: the word attackers fake in domains (gcash-verify.com, gca5h.com)
  name: 'GCash',            // how the brand appears in page titles
  aliases: ['...'],         // optional: other title names, e.g. Arabic (أبشر)
  domains: ['gcash.com'],   // official domains; their subdomains count too
  countrySites: true,       // optional: the brand has country sites we don't list (amazon.nl, shopee.sg)
  typos: false,             // optional: skip one-letter-typo matching (mobil.se vs Mobily); homoglyphs (mobi1y) still match
  unrelated: ['kraken.io'],  // optional: domains of a different company with the same name; brand rules skip them
  excludeWords: ['messenger'], // optional: official labels that are ordinary words, not brand words
  caseSensitiveName: true,  // optional: name and aliases only match in page titles with this exact capitalization
},
```

- **Keys must be distinctive.** A common word as a key (`maya`, `cash`) flags innocent sites.
- **`countrySites`** decides how an exact brand name on an unlisted domain is scored: small (+15) when
  the brand really has country sites, suspicious (+40) when it doesn't (`roblox.com.et`).
- **Prefer listing real country domains** (paypal.de) in `domains` over `countrySites`; use `countrySites` only when the set is open-ended (airbnb, amazon).
- **`typos: false`** is for brands whose key is an ordinary word or close to one (`mobily`, `booking`, `shopee`): their one-letter
  typos are mostly innocent sites (mobile.org, cooking.com). Leave it on for invented names (`google`, `instagram`).
- **`caseSensitiveName: true`** is for names that are ordinary words or acronyms (Zoom, Steam, Chase, Visa, BIR):
  "Zoom" in a title points at the brand, "zoom in" doesn't.
- **Don't list free hosting** (`github.io`, `blob.core.windows.net`, `web.app`, `pages.dev`): anyone can host
  phishing there, so being on them proves nothing.

## Adding a country

1. Create `xx.js` here, copying the shape of `ph.js` (`export default { ... };`)
2. Import it in `index.js` and add it to the `BRANDS` spread
3. Run `npm run check:brands` to confirm every domain is real
4. Run `npm test`
