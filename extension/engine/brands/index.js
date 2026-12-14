// All brand lists merged. To add a region, import its file here (see README.md in this folder).
import global from './global.js';
import sa from './sa.js';
import ph from './ph.js';

export const BRANDS = Object.freeze({ ...global, ...sa, ...ph });

export function officialBrand(host) {
  host = host.toLowerCase();
  for (const [key, brand] of Object.entries(BRANDS)) {
    if (brand.domains.some((d) => host === d || host.endsWith(`.${d}`))) return key;
  }
  return null;
}

// Words that identify a brand inside a domain: its key, plus distinctive official labels
// (alrajhibank, steamcommunity). Labels under 8 letters ("live", "office") are ordinary words.
export function brandWords(key, brand) {
  const labels = brand.domains.map((d) => d.split('.')[0]).filter((l) => l.length >= 8);
  return [...new Set([key, ...labels])].filter((w) => !brand.excludeWords?.includes(w));
}

export const allOfficialDomains = () => Object.values(BRANDS).flatMap((b) => b.domains);
