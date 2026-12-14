// URL-only checks. No DOM here, so the same file runs in the browser
// (as a content script) and in Node (for the tests in test/).

// The browser loads the brands/ files before this one (see manifest.json); Node has to require them.
if (typeof require === 'function') require('./brands/all.js');

// Free hosting: anyone can make paypal-login.github.io. The domain name itself says nothing about
// the brand, so only the user-chosen part (the subdomain) is checked.
const SHARED_HOSTING = new Set([
  'github.io', 'gitlab.io', 'pages.dev', 'web.app', 'firebaseapp.com', 'netlify.app', 'vercel.app',
  'herokuapp.com', 'blogspot.com', 'wordpress.com', 'weebly.com', 'wixsite.com', 'glitch.me',
  'azurewebsites.net', 'windows.net',
]);

// Characters attackers swap in to fake a brand name. Order matters: 'rn' before single chars.
const HOMOGLYPHS = [['rn', 'm'], ['vv', 'w'], ['0', 'o'], ['1', 'l'], ['3', 'e'], ['5', 's']];

// The registered domain: last two labels, or three for country domains like
// example.co.uk / example.com.au. A shortcut, not the full Public Suffix List (see README).
function baseDomain(host) {
  const labels = host.split('.');
  const countrySuffix = labels.length >= 3 && labels.at(-1).length === 2
    && ['co', 'com', 'org', 'net', 'ac', 'gov', 'edu'].includes(labels.at(-2));
  return labels.slice(countrySuffix ? -3 : -2).join('.');
}

// The brand whose official domain (or a subdomain of it) this host is, or null.
function officialBrand(host) {
  for (const [key, brand] of Object.entries(BRANDS)) {
    if (brand.domains.some((d) => host === d || host.endsWith('.' + d))) return key;
  }
  return null;
}

function normalize(label) {
  return HOMOGLYPHS.reduce((s, [from, to]) => s.split(from).join(to), label.toLowerCase());
}

// Levenshtein distance: how many single-character edits turn a into b.
function editDistance(a, b) {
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

// Returns a list of { points, reason } for anything suspicious about the URL.
function checkUrl(href) {
  const url = new URL(href);
  const host = url.hostname;
  const findings = [];
  const add = (points, reason) => findings.push({ points, reason });

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    add(30, 'Site uses a raw IP address instead of a domain name');
  }
  if (host.includes('xn--')) {
    add(30, 'Domain uses punycode, which can hide look-alike characters');
  }
  if (url.username || url.password) {
    add(30, `URL hides the real destination (${host}) behind an "@"`);
  }
  if (host.split('.').length > 4) {
    add(10, 'Unusually deep subdomain');
  }

  const base = baseDomain(host);
  const name = SHARED_HOSTING.has(base) ? '' : base.split('.')[0];
  const nameWords = name ? name.split('-') : [];
  const subdomainWords = host.split('.').slice(0, -base.split('.').length).flatMap((l) => l.split('-'));

  // Real government sites sit under a government suffix (gov.sa, gov.ph), which baseDomain keeps
  // out of these words. "gov" anywhere else (absher-gov.com, gov-ph.online) is a costume.
  if ([...nameWords, ...subdomainWords].includes('gov')) {
    add(30, `Uses "gov" in its address, but ${base} isn't a government domain`);
  }

  // On a brand's official domain, the brand checks below don't apply.
  if (officialBrand(host)) return findings;

  for (const [key, brand] of Object.entries(BRANDS)) {
    const finding = brandFinding(key, brand, { base, name, nameWords, subdomainWords });
    if (finding) add(...finding);
  }

  return findings;
}

// Words that identify a brand in a domain: its key, plus long distinctive labels of its official
// domains (alrajhibank, steamcommunity). Short labels like "live" or "office" are left out:
// they're ordinary words and would flag innocent sites.
function brandWords(key, brand) {
  const labels = brand.domains.map((d) => d.split('.')[0]).filter((l) => l.length >= 8);
  return [...new Set([key, ...labels])];
}

// At most one finding per brand: the strongest that applies. Returns [points, reason] or null.
function brandFinding(key, brand, { base, name, nameWords, subdomainWords }) {
  const words = brandWords(key, brand);

  if (words.includes(name)) {
    // Exact brand name on a domain that isn't listed (roblox.com.et, amazon.nl).
    // Brands with country sites, and short keys that other companies share (BDO, PNB), get a small bump.
    if (brand.countrySites || key.length < 5) {
      return [15, `Uses the ${brand.name} name, but ${base} isn't on its known domain list (could be a country site or another company)`];
    }
    return [40, `${brand.name} doesn't use ${base}. Its sites are ${brand.domains.slice(0, 3).join(', ')}`];
  }

  // Look-alikes. One-letter typos only for words of 6+ letters: shorter ones hit real words (gcash vs cash).
  const lookalike = words.find((w) => normalize(name) === w || (w.length >= 6 && editDistance(name, w) === 1));
  if (lookalike) return [40, `"${name}" looks like "${lookalike}" (${brand.name})`];

  if (nameWords.some((w) => words.includes(w))) {
    return [35, `Uses the ${brand.name} name, but ${base} isn't an official ${brand.name} domain`];
  }
  const inSubdomain = subdomainWords.find((w) => words.includes(w));
  if (inSubdomain) return [35, `"${inSubdomain}" is in the subdomain, but the real domain is ${base}`];

  return null;
}

if (typeof module !== 'undefined') module.exports = { baseDomain, officialBrand, checkUrl };
