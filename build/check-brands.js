// Checks every official brand domain against the Tranco top-1M list; domains not in it get a
// DNS lookup. A domain that doesn't resolve is probably a typo. Usage: npm run check:brands
import { promises as dns } from 'node:dns';
import { BRANDS } from '../extension/engine/brands/index.js';
import { fetchTrancoTop } from './sources.js';

async function resolves(domain) {
  for (const lookup of [dns.resolve4, dns.resolve6]) {
    try {
      if ((await lookup.call(dns, domain)).length) return true;
    } catch {}
  }
  return false;
}

const top = await fetchTrancoTop(1_000_000);
const ranks = new Map(top.map((d, i) => [d, i + 1]));
const unranked = [];
const dead = [];
for (const [key, brand] of Object.entries(BRANDS)) {
  for (const domain of brand.domains) {
    const rank = ranks.get(domain);
    if (!rank) ((await resolves(domain)) ? unranked : dead).push(`${domain} (${key})`);
    console.log(`${rank ? String(rank).padStart(7) : '      -'}  ${domain}`);
  }
}
if (unranked.length) console.log(`\nNot in the top 1M but the domain exists, check it's really the brand's:\n  ${unranked.join('\n  ')}`);
if (dead.length) console.log(`\nDomain doesn't resolve, probably a typo:\n  ${dead.join('\n  ')}`);
if (!unranked.length && !dead.length) console.log('\nAll official domains are in the top 1M.');
if (dead.length) process.exitCode = 1;
