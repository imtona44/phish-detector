# Contributing

Thanks for helping. Everything runs on Node 22+, with no other installs except Playwright for browser tests.

```
npm install
npm test            # unit tests
npm run test:e2e    # browser scenarios (first time: npx playwright install chromium)
npm run measure     # release gate: false blocks on real sites

# the real list against reported phishing and live legitimate sites
npm run build:lists -- --out site/lists --save site/sources
npm run test:real
```

## Add or fix a brand

Brands live in `extension/engine/brands/` (one file per region). The entry format and rules are in
[extension/engine/brands/README.md](extension/engine/brands/README.md). After editing:

```
npm run check:brands
npm test
npm run measure
```

A brand change must keep `npm run measure` passing (0 blocks in the top 100k, ≤0.05% in ranks 100k–1M,
≤0.10% at a password field). Before a release, also run `npm run update:sites`, `update:popular` and `update:psl`.

## Add a country

Follow "Adding a country" in `extension/engine/brands/README.md`.

## Add a translation

1. Copy `extension/_locales/en/messages.json` to `extension/_locales/<code>/messages.json`
   (`<code>` is a Chrome locale code such as `ar`, `fil`, `es`).
2. Translate every `message` value. Keep `$PLACEHOLDERS$` as they are.
3. Load the extension with your browser set to that language and check the block page and popup.

## Report a false block

Use "Report a mistake" on the block page, or open a "False block" issue.
