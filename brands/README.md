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
},
```

- **Keys must be distinctive.** A common word as a key (`maya`, `cash`) flags innocent sites.
- **`countrySites`** decides how an exact brand name on an unlisted domain is scored: small (+15) when
  the brand really has country sites, suspicious (+40) when it doesn't (`roblox.com.et`).
- **Don't list free hosting** (`github.io`, `blob.core.windows.net`, `web.app`, `pages.dev`): anyone can host
  phishing there, so being on them proves nothing.

## Adding a country

1. Create `xx.js` here, copying the shape of `ph.js`
2. Add `"brands/xx.js"` to `content_scripts.js` in `manifest.json`, before `checks.js`
3. Add `require('./xx.js')` to `all.js`
4. Run `node scripts/check-brands.js` to confirm every domain is real
