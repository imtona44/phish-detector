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
let allBrandWords = null;

// How a label reads to a person once look-alike letters are taken as Latin: аррӏе → apple.
export function latinSkeleton(text) {
  const plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return normalizeHomoglyphs([...plain].map((c) => CONFUSABLES[c] ?? c).join(''));
}

// An internationalized label is suspicious if it mixes Latin with a look-alike script, or reads as
// a brand name. A plain Arabic, Thai or Chinese name is not.
function deceptiveIdnLabel(label) {
  let decoded;
  try {
    decoded = decodePunycode(label);
  } catch {
    return true; // not valid punycode: nothing legitimate looks like this
  }
  if (LOOKALIKE_SCRIPTS.filter((re) => re.test(decoded)).length > 1) return true;
  allBrandWords ??= Object.entries(BRANDS).flatMap(([key, brand]) => brandWords(key, brand));
  const skeleton = latinSkeleton(decoded);
  const parts = skeleton.split('-');
  return allBrandWords.some((w) => parts.includes(w) || (w.length >= 5 && skeleton.includes(w)));
}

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
  // Many countries use gov.xx itself as a site (gov.am, gov.je, gov.mb.ca), and registries reserve it.
  const realGov = name === 'gov' && /(^|\.)[a-z]{2}$/.test(suffix);
  if ([...(realGov ? [] : nameWords), ...subdomainWords].includes('gov')) add('fake-gov', 'risk', { domain: reg });

  if (popular || officialBrand(host)) return evidence;

  for (const [key, brand] of Object.entries(BRANDS)) {
    if (brand.unrelated?.includes(reg)) continue; // a different company with the same name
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
    const word = words.find((w) => (w.length >= 4 && normalizeHomoglyphs(name) === w) || isTypo(name, w, brand));
    if (word) return { code: 'lookalike', kind: 'hard', params: { ...params, word } };
  }
  if (nameWords.some((w) => words.includes(w))) return { code: 'brand-with-words', kind: 'risk', params };
  if (subdomainWords.some((w) => words.includes(w))) return { code: 'brand-in-subdomain', kind: 'hard', params };
  return null;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whole-word match in any script: \b only knows English letters, so boundaries use \p{L}/\p{N}.
// caseSensitive: for brands named like ordinary words (Zoom, Steam, Chase).
export function containsWord(text, word, caseSensitive = false) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, caseSensitive ? 'u' : 'iu').test(text);
}

// "Sign in with Google" is a single sign-on button, not a claim to be Google.
const withoutSso = (text, name) =>
  text.replace(new RegExp(`(?:sign\\s?in|log\\s?in|continue)\\s+with\\s+${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'giu'), ' ');

// Payment and sign-in providers that small sites legitimately post forms to. Their subdomains count too.
export const FORM_PROVIDERS = [
  'stripe.com', 'paypal.com', 'adyen.com', 'braintreegateway.com', 'checkout.com', 'squareup.com', '2checkout.com',
  'paymongo.com', 'xendit.co', 'moyasar.com', 'hyperpay.com', 'payfort.com',
  'auth0.com', 'okta.com', 'onelogin.com', 'login.microsoftonline.com', 'accounts.google.com', 'appleid.apple.com', 'facebook.com',
];

// Where the focused field's form sends its data, or null. The action is attacker-controlled
// markup; an unparseable one yields no form evidence, not an exception.
export function formTarget(facts, href) {
  if (!facts?.formAction) return null;
  try {
    const target = new URL(facts.formAction, href);
    return target.protocol === 'http:' || target.protocol === 'https:' ? target : null;
  } catch {
    return null;
  }
}

// Page facts come from the content script when a sensitive field is focused.
// isPopularTarget(host): whether the form's target host is a popular site (the caller has the list).
export function pageEvidence(facts, href, { isPopularTarget = () => false } = {}) {
  const host = normalizeHost(new URL(href).hostname);
  const reg = registrableDomain(host) ?? host;
  const pageBrand = officialBrand(host);
  const evidence = [];

  const text = [facts.title, ...facts.headings].join('\n');
  const hit = Object.entries(BRANDS).find(([key, b]) =>
    key !== pageBrand && [b.name, ...(b.aliases ?? [])].some((n) => containsWord(withoutSso(text, n), n, b.caseSensitiveName)));
  if (hit) {
    evidence.push({ code: 'brand-in-page', kind: 'risk', params: { domain: reg, brand: hit[1].name, official: hit[1].domains[0] } });
  }

  const target = formTarget(facts, href);
  if (target) {
    const targetHost = normalizeHost(target.hostname);
    const targetReg = registrableDomain(targetHost) ?? targetHost;
    const trusted = officialBrand(targetHost) || isPopularTarget(targetHost)
      || hostLevels(targetHost).some((level) => FORM_PROVIDERS.includes(level));
    if (targetReg !== reg && !trusted) {
      evidence.push({ code: 'form-elsewhere', kind: 'risk', params: { domain: reg, target: targetHost } });
    }
  }
  return evidence;
}
