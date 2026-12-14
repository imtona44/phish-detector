// Evidence: individual findings about a URL or page, each "hard" (block on open) or
// "risk" (block only when a sensitive field is used). Never summed into a score.
import { registrableDomain, publicSuffix, isIp, isSharedHosting, normalizeHost } from './domain.js';
import { BRANDS, officialBrand, brandWords } from './brands/index.js';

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

export function urlEvidence(href, { popular }) {
  const host = normalizeHost(new URL(href).hostname);
  const evidence = [];
  const add = (code, kind, params) => evidence.push({ code, kind, params });

  if (isIp(host)) {
    add('ip-host', 'risk', { host });
    return evidence;
  }
  if (host.split('.').some((label) => label.startsWith('xn--'))) add('punycode', 'risk', { host });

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
  if ([...nameWords, ...subdomainWords].includes('gov')) add('fake-gov', 'risk', { domain: reg });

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

// Whole-word match in any script: \b only knows English letters, so boundaries use \p{L}/\p{N}.
export function containsWord(text, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

// Page facts come from the content script when a sensitive field is focused.
export function pageEvidence(facts, href) {
  const host = normalizeHost(new URL(href).hostname);
  const reg = registrableDomain(host) ?? host;
  const pageBrand = officialBrand(host);
  const evidence = [];

  const text = [facts.title, ...facts.headings].join('\n');
  const hit = Object.entries(BRANDS).find(([key, b]) =>
    key !== pageBrand && [b.name, ...(b.aliases ?? [])].some((n) => containsWord(text, n)));
  if (hit) {
    evidence.push({ code: 'brand-in-page', kind: 'risk', params: { domain: reg, brand: hit[1].name, official: hit[1].domains[0] } });
  }

  // The action is attacker-controlled markup; an unparseable one yields no form evidence, not an exception.
  let target = null;
  if (facts.formAction) {
    try {
      target = new URL(facts.formAction, href);
    } catch {
      target = null;
    }
  }
  if (target) {
    const targetHost = normalizeHost(target.hostname);
    const sameBrand = pageBrand && officialBrand(targetHost) === pageBrand;
    const targetReg = registrableDomain(targetHost) ?? targetHost;
    if (target.protocol.startsWith('http') && targetReg !== reg && !sameBrand) {
      evidence.push({ code: 'form-elsewhere', kind: 'risk', params: { domain: reg, target: targetHost } });
    }
  }
  return evidence;
}
