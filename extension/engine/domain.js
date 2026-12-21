// Registrable-domain parsing with the Public Suffix List (https://publicsuffix.org).
// "Registrable domain" = public suffix + one label: www.roblox.com.et → roblox.com.et.
import { ICANN, PRIVATE } from './psl-data.js';
import { FREE_HOSTING } from './hosting.js';

const exact = new Set();
const wildcard = new Set(); // "*.ck" stored as "ck"
const exception = new Set(); // "!www.ck" stored as "www.ck"
const shared = new Set(); // private-section suffixes: anyone can register a name under them

for (const [rules, isPrivate] of [[ICANN, false], [PRIVATE, true], [FREE_HOSTING, true]]) {
  for (const rule of rules) {
    if (rule.startsWith('!')) exception.add(rule.slice(1));
    else if (rule.startsWith('*.')) wildcard.add(rule.slice(2));
    else exact.add(rule);
    if (isPrivate && !rule.startsWith('!')) shared.add(rule.replace(/^\*\./, ''));
  }
}

export const normalizeHost = (host) => host.toLowerCase().replace(/\.$/, '');

export const isIp = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');

// Longest matching rule wins; exceptions beat wildcards; unknown endings use the default rule "*".
export function publicSuffix(host) {
  const labels = normalizeHost(host).split('.');
  for (let i = 0; i < labels.length; i++) {
    const candidate = labels.slice(i).join('.');
    if (exception.has(candidate)) return labels.slice(i + 1).join('.');
    if (exact.has(candidate)) return candidate;
    if (i + 1 < labels.length && wildcard.has(labels.slice(i + 1).join('.'))) return candidate;
  }
  return labels.at(-1);
}

export function registrableDomain(host) {
  host = normalizeHost(host);
  if (isIp(host)) return host;
  const suffix = publicSuffix(host);
  if (host === suffix) return null;
  const rest = host.slice(0, -(suffix.length + 1)).split('.');
  return `${rest.at(-1)}.${suffix}`;
}

export function isSharedHosting(suffix) {
  return shared.has(suffix) || shared.has(suffix.split('.').slice(1).join('.'));
}

export function hostLevels(host) {
  host = normalizeHost(host);
  const reg = registrableDomain(host);
  if (!reg || reg === host) return [host];
  const labels = host.split('.');
  const count = labels.length - reg.split('.').length + 1;
  return Array.from({ length: count }, (_, i) => labels.slice(i).join('.'));
}
