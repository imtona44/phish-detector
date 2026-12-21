// Evidence: individual findings about a URL or page, each "hard" (block on open) or
// "risk" (block only when a sensitive field is used). Never summed into a score.
import { registrableDomain, publicSuffix, isIp, isSharedHosting, normalizeHost, hostLevels } from './domain.js';
import { BRANDS, officialBrand, brandWords } from './brands/index.js';
import { decodePunycode } from './punycode.js';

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

const isTypo = (name, word, brand) =>
  brand.typos !== false &&
  word.length >= TYPO_MIN_LENGTH && Math.abs(name.length - word.length) <= 1 && editDistance(name, word) === 1;

// Letters from other scripts that look like Latin ones (Cyrillic, Greek, Armenian, a few Latin
// extensions). Accents are removed separately.
const CONFUSABLES = {
  а: 'a', в: 'b', г: 'r', д: 'd', е: 'e', з: '3', і: 'i', ј: 'j', к: 'k', м: 'm', н: 'h', о: 'o', п: 'n', р: 'p',
  с: 'c', т: 't', у: 'y', х: 'x', ь: 'b', ѕ: 's', ԁ: 'd', ӏ: 'l', һ: 'h', ԛ: 'q', ԝ: 'w', ү: 'y', ɡ: 'g',
  α: 'a', β: 'b', γ: 'y', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w',
  օ: 'o', ս: 'u', հ: 'h', ո: 'n', զ: 'q', ց: 'g',
  ı: 'i', ɑ: 'a', ł: 'l', ø: 'o', đ: 'd', ħ: 'h',
};
const LOOKALIKE_SCRIPTS = ['Latin', 'Cyrillic', 'Greek', 'Armenian', 'Cherokee'].map((s) => new RegExp(`\\p{Script=${s}}`, 'u'));
const NOT_LATIN = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}\p{Script=Cherokee}]/u;
let allBrandWords = null;

// How a label reads to a person once look-alike letters are taken as Latin: аррӏе → apple.
export function latinSkeleton(text) {
  const plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return normalizeHomoglyphs([...plain].map((c) => CONFUSABLES[c] ?? c).join(''));
}

// An internationalized label is suspicious if one of its words mixes Latin with a look-alike script,
// or reads as a brand name. A plain Arabic, Thai or Chinese name is not, nor is it-компания.
function deceptiveIdnLabel(label) {
  let decoded;
  try {
    decoded = decodePunycode(label);
  } catch {
    return true; // not valid punycode: nothing legitimate looks like this
  }
  if (decoded.split('-').some((word) => LOOKALIKE_SCRIPTS.filter((re) => re.test(word)).length > 1)) return true;
  allBrandWords ??= Object.entries(BRANDS).flatMap(([key, brand]) => brandWords(key, brand));
  const skeleton = latinSkeleton(decoded);
  const parts = skeleton.split('-');
  // Inside a longer word it only counts when it is spelled with foreign letters (applebaum-küche is fine).
  return allBrandWords.some((w) => parts.includes(w) || (w.length >= 5 && NOT_LATIN.test(decoded) && skeleton.includes(w)));
}

// Governments whose site is gov.xx itself, where the registry doesn't treat gov.xx as a suffix.
// A fixed list, because on many open endings (gov.cc, gov.ws) anyone could register it.
const REAL_GOV = new Set(`gov.ab.ca gov.bc.ca gov.mb.ca gov.nb.ca gov.nl.ca gov.ns.ca gov.nt.ca gov.nu.ca gov.on.ca
  gov.edmonton.ab.ca gov.spb.ru gov.pe.ca gov.sk.ca gov.yk.ca gov.am gov.bg gov.bi gov.cv gov.cz gov.gg gov.hu gov.ie gov.im gov.je gov.krd gov.ky
  gov.si gov.sk gov.sr gov.st gov.tc gov.vg gov.vu gov.scot gov.wales gov.uk`.split(/\s+/));

export function urlEvidence(href, { popular }) {
  const host = normalizeHost(new URL(href).hostname);
  const evidence = [];
  const add = (code, kind, params) => evidence.push({ code, kind, params });

  if (isIp(host)) {
    add('ip-host', 'risk', { host });
    return evidence;
  }
  if (host.split('.').some((label) => label.startsWith('xn--') && deceptiveIdnLabel(label))) add('punycode', 'risk', { host });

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
  // Only governments, the military, US schools and banks can register under these.
  const restricted = /^(gov|mil|edu|bank|(gov|gob|gouv|govt|gub|go|mil|bank)\.[a-z]{2})$/.test(suffix) || REAL_GOV.has(reg);
  if (!restricted && ![...REAL_GOV].some((g) => host.endsWith(`.${g}`)) && [...nameWords, ...subdomainWords].includes('gov')) add('fake-gov', 'risk', { domain: reg });

  if (popular || officialBrand(host)) return evidence;
  if (restricted) return evidence; // visa.gov.bd is about visas, not Visa
  const school = /^(edu|ac)\.[a-z]{2}$/.test(suffix); // mostly schools, but some (edu.pl) sell to anyone

  for (const [key, brand] of Object.entries(BRANDS)) {
    if (brand.unrelated?.includes(reg)) continue; // a different company with the same name
    if (school && isOrdinary(key, brand)) continue; // visa.ac.uk, bpi.ac.th
    const found = brandEvidence(key, brand, { host, shared, reg, name, nameWords, subdomainWords });
    if (found) evidence.push(found);
  }
  return evidence;
}

// Names that are also everyday words or short acronyms (steam, visa, bir): on their own they prove little.
const isOrdinary = (key, brand) => brand.ordinaryWord || key.length < 5;

// Endings that make a copied address look official. Not .dev, .io or .tools: slack.dev.my-company.com is
// a company's own test server.
const COPIED_ENDING = /\.(com|org|net|(?!io$|me$|co$|ai$)[a-z]{2})$/;

// The strongest finding for one brand, or null.
function brandEvidence(key, brand, { host, shared, reg, name, nameWords, subdomainWords }) {
  const words = brandWords(key, brand);
  const params = { domain: reg, brand: brand.name, official: brand.domains[0] };

  if (name && words.includes(name)) {
    // Brands with country sites (amazon.nl) and short shared names (bdo.com) only count as risk.
    const kind = brand.countrySites || key.length < 5 ? 'risk' : 'hard';
    return { code: 'brand-unofficial-domain', kind, params };
  }
  if (name) {
    const word = words.find((w) => (w.length >= 4 && normalizeHomoglyphs(name) === w) || isTypo(name, w, brand));
    if (word) return { code: 'lookalike', kind: 'hard', params: { ...params, word } };
  }
  // paypa1-login.com, paypa1.weebly.com: a brand word with letters swapped has no honest reading.
  const swapped = [...nameWords, ...(shared ? subdomainWords : [])].find((w) => !words.includes(w) && words.some((k) => k.length >= 5 && normalizeHomoglyphs(w) === k));
  if (swapped) return { code: 'lookalike', kind: 'hard', params: { ...params, word: normalizeHomoglyphs(swapped) } };
  if (!brand.genericTrade && nameWords.some((w) => words.includes(w))) return { code: 'brand-with-words', kind: 'risk', params };
  // paypal.com.secure-login.xyz copies a whole official address. The only honest sites that do are
  // library proxies (www.linkedin.com.ezproxy.my-school.org), so those wait for a sensitive field.
  const sub = `.${host.slice(0, -reg.length)}`;
  if (brand.domains.some((d) => d.length >= 6 && COPIED_ENDING.test(d) && sub.includes(`.${d}.`))) return { code: 'brand-in-subdomain', kind: /proxy/.test(sub) ? 'risk' : 'hard', params };
  const label = subdomainWords.find((w) => words.includes(w));
  if (label && !(brand.genericTrade && !shared)) {
    // On free hosting anyone can take any name: paypal-login.weebly.com has no honest reading,
    // apple-pie-recipes.weebly.com does.
    if (shared) return { code: 'brand-in-subdomain', kind: isOrdinary(key, brand) || brand.commonSubdomain ? 'risk' : 'hard', params };
    // booking.my-hotel.com and github.my-company.com are how those services are normally set up.
    // Only exactly like that: accounts.google.my-site.xyz and microsoftonline.my-site.xyz aren't.
    const usual = (brand.commonSubdomain || key.length < 5) && label === key && host === `${key}.${reg}`;
    return usual ? null : { code: 'brand-in-subdomain', kind: 'risk', params };
  }
  return null;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whole-word match in any script: \b only knows English letters, so boundaries use \p{L}/\p{N}.
// caseSensitive: for brands named like ordinary words (Zoom, Steam, Chase).
export function containsWord(text, word, caseSensitive = false) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, caseSensitive ? 'u' : 'iu').test(text);
}

// Naming a company isn't claiming to be it: "Sign in with Google or Facebook", "Pay with PayPal",
// "We accept Visa and Mastercard", "Follow us on Facebook", "Shipping by DHL". Only the names listed
// right after such a phrase are ignored, and only if that part of the text ends there: "Sign in with
// Microsoft - Microsoft Account" and "Delivery by DHL Express: pay the customs fee" still claim a brand.
let mention = null;
function withoutMentions(text) {
  if (!mention) {
    const names = Object.values(BRANDS).flatMap((b) => [b.name, ...(b.aliases ?? [])]).sort((a, b) => b.length - a.length).map(escapeRegExp).join('|');
    const phrases = [
      '(?:sign|log)[ -]?(?:in|on|up)\\s+(?:with|via|using|through)', 'register\\s+(?:with|via|using)', 'continue\\s+with',
      '(?:pay|check\\s?out|buy|donate|book|order)\\s+(?:with|via|using|through|on|by)', '(?:follow|find|like|contact|message)\\s+us\\s+(?:on|via|at)',
      'we\\s+accept', '(?:shipping|shipped|delivery|delivered|payments?|powered|hosted|secured)\\s+(?:with|via|by)', 'available\\s+on',
      '(?:plugin|integration|alternatives?|guide|tutorial|template)s?\\s+(?:for|to)',
    ].join('|');
    const item = `(?:your\\s+|an?\\s+)?(?:microsoft 365|office 365|amex|${names}|(?:credit|debit)?\\s*cards?|e-?mail|phone|sso)`;
    mention = new RegExp(`(?<![\\p{L}\\p{N}])(?:${phrases})\\s+${item}(?:\\s*(?:,|/|&|\\bor\\b|\\band\\b)+\\s*${item})*`
      + `(?:\\s+(?:account|to continue|instead|now|here))?(?=\\s*(?:$|[|\\n·•–—.!?)]|-\\s))`, 'giu');
  }
  return text.replace(mention, ' ');
}

// Payment and sign-in providers that small sites legitimately post forms to. Their subdomains count too.
export const FORM_PROVIDERS = [
  'stripe.com', 'paypal.com', 'adyen.com', 'braintreegateway.com', 'checkout.com', 'squareup.com', '2checkout.com',
  'paymongo.com', 'xendit.co', 'moyasar.com', 'hyperpay.com', 'payfort.com',
  'auth0.com', 'okta.com', 'onelogin.com', 'login.microsoftonline.com', 'accounts.google.com', 'appleid.apple.com', 'facebook.com',
];

// Where the focused field's form can send its data. The actions are attacker-controlled markup; an
// unparseable one yields no target, not an exception.
export function formTargets(facts, href) {
  return (facts?.formActions ?? []).flatMap((action) => {
    try {
      const target = new URL(action, href);
      return target.protocol === 'http:' || target.protocol === 'https:' ? [normalizeHost(target.hostname)] : [];
    } catch {
      return [];
    }
  });
}

// Page facts come from the content script when a sensitive field is focused.
// isPopularTarget(host): whether the form's target host is a popular site (the caller has the list).
export function pageEvidence(facts, href, { isPopularTarget = () => false } = {}) {
  const host = normalizeHost(new URL(href).hostname);
  const reg = registrableDomain(host) ?? host;
  const pageBrand = officialBrand(host);
  const evidence = [];

  const text = withoutMentions([facts.title, ...facts.headings].join('\n'));
  const hit = Object.entries(BRANDS).find(([key, b]) =>
    key !== pageBrand && [b.name, ...(b.aliases ?? [])].some((n) => containsWord(text, n, b.caseSensitiveName)));
  if (hit) {
    evidence.push({ code: 'brand-in-page', kind: 'risk', params: { domain: reg, brand: hit[1].name, official: hit[1].domains[0] } });
  }

  for (const target of new Set(formTargets(facts, href))) {
    const trusted = officialBrand(target) || isPopularTarget(target) || hostLevels(target).some((level) => FORM_PROVIDERS.includes(level));
    if ((registrableDomain(target) ?? target) !== reg && !trusted) {
      evidence.push({ code: 'form-elsewhere', kind: 'risk', params: { domain: reg, target } });
      break; // one is enough
    }
  }
  return evidence;
}
