import { readFile } from 'node:fs/promises';

// Where the lists come from. Terms were checked on 2026-12-21 (see NOTICE).
// verified: every entry was confirmed by an analyst before it was listed. Entries from the other
// sources never block a whole site that is in the top 1M (see filterDomains).
// Not used, because their terms forbid it: OpenPhish, PhishTank, Phishing Army (see NOTICE).
export const SOURCES = [
  {
    name: 'CERT Polska warning list', kind: 'domains', license: 'https://cert.pl/lista-ostrzezen/ (any purpose)', verified: true,
    url: 'https://hole.cert.pl/domains/v2/domains.txt',
  },
  {
    name: 'PhishDestroy destroylist (primary)', kind: 'domains', license: 'MIT', verified: false,
    url: 'https://raw.githubusercontent.com/phishdestroy/destroylist/main/list.txt',
  },
  // phish.co.za is the project's live copy. The same files in its GitHub repo stopped updating in 2025.
  {
    name: 'Phishing.Database (active domains)', kind: 'domains', license: 'MIT', verified: false,
    url: 'https://phish.co.za/latest/phishing-domains-ACTIVE.txt',
  },
  {
    name: 'Phishing.Database (active links)', kind: 'urls', license: 'MIT', verified: false,
    url: 'https://phish.co.za/latest/phishing-links-ACTIVE.txt',
  },
];

export async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

// The sources as last saved by build-lists.js (--save), so tests and measurements don't download
// the same files again from volunteer-run servers. Falls back to the network.
export async function sourceText(source) {
  try {
    return await readFile(new URL(`../site/sources/${SOURCES.indexOf(source)}.txt`, import.meta.url), 'utf8');
  } catch {
    return fetchText(source.url);
  }
}

// Tranco (https://tranco-list.eu): research ranking of the most popular sites.
export async function fetchTrancoTop(n) {
  const latest = JSON.parse(await fetchText('https://tranco-list.eu/api/lists/date/latest'));
  const text = await fetchText(latest.download);
  return text.trim().split('\n').slice(0, n).map((line) => line.trim().split(',')[1]);
}
