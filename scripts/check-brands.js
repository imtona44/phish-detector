// Checks every official domain in brands/ against the Tranco top-1M list (tranco-list.eu),
// a research ranking of the most popular sites. Domains not in the list get a DNS lookup:
// smaller real sites (some government ones) still resolve, typos usually don't.
// Usage: node scripts/check-brands.js

require('../brands/all.js');
const dns = require('node:dns').promises;

async function resolves(domain) {
  for (const lookup of [dns.resolve4, dns.resolve6]) {
    try { if ((await lookup.call(dns, domain)).length) return true; } catch {}
  }
  return false;
}

async function main() {
  const latest = await (await fetch('https://tranco-list.eu/api/lists/date/latest')).json();
  console.log(`Tranco list ${latest.list_id} (${latest.created_on.slice(0, 10)}), downloading…`);

  const csv = await (await fetch(latest.download)).text();
  const ranks = new Map(csv.trim().split('\n').map((line) => {
    const [rank, domain] = line.trim().split(',');
    return [domain, Number(rank)];
  }));

  const unranked = [];
  const dead = [];
  for (const [key, brand] of Object.entries(BRANDS)) {
    for (const domain of brand.domains) {
      const rank = ranks.get(domain);
      if (!rank) (await resolves(domain) ? unranked : dead).push(`${domain} (${key})`);
      console.log(`${rank ? String(rank).padStart(7) : '      -'}  ${domain}`);
    }
  }

  if (unranked.length) console.log(`\nNot in the top 1M but the domain exists, check it's really the brand's:\n  ${unranked.join('\n  ')}`);
  if (dead.length) console.log(`\nDomain doesn't resolve, probably a typo:\n  ${dead.join('\n  ')}`);
  if (!unranked.length && !dead.length) console.log('\nAll official domains are in the top 1M.');
  if (dead.length) process.exitCode = 1;
}

main();
