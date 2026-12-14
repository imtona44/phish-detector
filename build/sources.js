// Where the lists come from. Terms were checked on 2026-12-13 (see NOTICE).
// OpenPhish (personal use only) and PhishTank (shared API key) are deliberately not used.
// Phishing Army is disabled: several of its upstream sources forbid redistribution (see NOTICE).
export const SOURCES = [
  {
    name: 'Phishing.Database (active domains)', kind: 'domains', license: 'MIT', enabled: true,
    url: 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE.txt',
  },
  {
    name: 'Phishing.Database (active links)', kind: 'urls', license: 'MIT', enabled: true,
    url: 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-links-ACTIVE.txt',
  },
  {
    name: 'Phishing Army (extended)', kind: 'domains', license: 'https://phishing.army/license/', enabled: false,
    url: 'https://phishing.army/download/phishing_army_blocklist_extended.txt',
  },
];

export async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

// Tranco (https://tranco-list.eu): research ranking of the most popular sites.
export async function fetchTrancoTop(n) {
  const latest = JSON.parse(await fetchText('https://tranco-list.eu/api/lists/date/latest'));
  const text = await fetchText(latest.download);
  return text.trim().split('\n').slice(0, n).map((line) => line.trim().split(',')[1]);
}
